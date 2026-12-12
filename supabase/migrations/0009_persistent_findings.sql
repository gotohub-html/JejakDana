begin;
-- Preserve the origin of a finding even after a new progress report or moderation.
create table if not exists public.project_findings (
  id uuid primary key default gen_random_uuid(),
  project_id text not null references public.projects(id) on delete cascade,
  progress_update_id text references public.progress_updates(id) on delete cascade,
  opened_at timestamptz not null,
  unique nulls not distinct (project_id, progress_update_id),
  unique (project_id, id)
);
alter table public.project_findings enable row level security;
revoke all on public.project_findings from public, anon, authenticated, service_role;
grant select, insert on public.project_findings to service_role;

alter table public.responses add column if not exists finding_id uuid;
do $$ begin
  alter table public.responses add constraint responses_project_finding
    foreign key (project_id, finding_id) references public.project_findings(project_id, id);
exception when duplicate_object then null; end $$;

-- The two partial unique indexes on verifications enforce one account per round.
create or replace view public.finding_quorums as
select v.project_id, v.progress_update_id,
       (array_agg(v.created_at order by v.created_at, v.id))[3] as reached_at
from public.verifications v join public.profiles pf on pf.id = v.user_id
where v.moderation = 'terbit' and v.verdict = 'tidak_sesuai'
  and v.within_geofence and not v.low_accuracy
  and pf.created_at <= v.created_at - interval '7 days'
group by v.project_id, v.progress_update_id
having count(distinct v.user_id) >= 3;
revoke all on public.finding_quorums from public, anon, authenticated;
grant select on public.finding_quorums to service_role;

create or replace function public.record_finding() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.moderation = 'terbit' and new.verdict = 'tidak_sesuai' then
    -- Serialize simultaneous votes before counting them under READ COMMITTED.
    perform pg_advisory_xact_lock(hashtextextended('finding:' || new.project_id, 0));
    insert into project_findings (project_id, progress_update_id, opened_at)
    select project_id, progress_update_id, reached_at from finding_quorums
    where project_id = new.project_id and progress_update_id is not distinct from new.progress_update_id
    on conflict (project_id, progress_update_id) do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_record_finding on public.verifications;
create trigger trg_record_finding after insert or update of moderation, verdict, within_geofence, low_accuracy
  on public.verifications for each row execute function public.record_finding();

insert into public.project_findings (project_id, progress_update_id, opened_at)
select project_id, progress_update_id, reached_at from public.finding_quorums
on conflict (project_id, progress_update_id) do nothing;

-- A zero claim can be confirmed. Positive claims cannot match "belum ada".
create or replace function public.validate_field_observation() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  reported integer;
  quantity numeric;
begin
  if new.physical_state = 'belum_ada' and new.verdict = 'sesuai' then
    select progress_pct, completed_volume into reported, quantity from progress_updates
      where project_id = new.project_id and id = new.progress_update_id;
    if reported is distinct from 0 or coalesce(quantity, 0) <> 0 then
      raise exception 'INVALID_ZERO_CONFIRMATION' using errcode = '23514';
    end if;
  end if;
  if (new.physical_state = 'belum_ada' and new.observed_volume > 0)
    or (new.physical_state = 'sudah_selesai' and new.observed_volume = 0) then
    raise exception 'INVALID_OBSERVED_VOLUME' using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_field_observation on public.verifications;
create trigger trg_field_observation before insert or update of progress_update_id, physical_state, observed_volume, verdict
  on public.verifications for each row execute function public.validate_field_observation();
alter table public.verifications drop constraint if exists chk_no_belum_ada_sesuai;

create or replace function validate_work_volume() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  target numeric;
  unit text;
  manual boolean;
begin
  select target_volume, lower(trim(target_unit)), work_type in ('bangunan_gedung', 'pelatihan')
    into target, unit, manual
    from projects where id = new.project_id for share;
  -- Reset demo imports historical reports without measurement fields.
  if new.id = 'prog-cm01-2' and new.progress_pct = 30 and new.completed_volume is null
     and new.caption like 'Pengecoran segmen pertama sepanjang 180 meter dari target 600 meter%'
     and target = 600 and unit = 'm' and exists (
       select 1 from projects p join villages d on d.id = p.village_id
       where p.id = new.project_id and d.is_demo and p.code = 'CM-01'
     ) then
    new.completed_volume := 180;
    new.target_volume_snapshot := target;
    new.target_unit_snapshot := unit;
  end if;
  if new.completed_volume is null then
    if new.target_volume_snapshot is not null or new.target_unit_snapshot is not null
       or (new.content_hash is not null and not manual and target > 0 and unit not in ('', 'paket')
           and not (target = 1 and unit = 'unit')) then
      raise exception 'MISSING_VOLUME' using errcode = '23514';
    end if;
    return new;
  end if;
  if manual or target is null or target <= 0 or unit is null or unit in ('','paket')
     or (target = 1 and unit = 'unit')
     or target is distinct from new.target_volume_snapshot
     or unit is distinct from new.target_unit_snapshot
     or new.completed_volume not between 0 and target
     or round(new.completed_volume, 3) <> new.completed_volume
     or (unit in ('unit','titik','peserta','buah','orang') and trunc(new.completed_volume) <> new.completed_volume) then
    raise exception 'INVALID_VOLUME' using errcode = '23514';
  end if;
  new.progress_pct := case when new.completed_volume = target then 100
    else least(99, round(new.completed_volume * 100 / target)) end;
  return new;
end;
$$;
create or replace view project_summary as
select
  p.id as project_id,
  p.code as project_code,
  p.budget_million,
  p.budget_idr,
  d.disbursed_million,
  d.disbursed_idr,
  case
    when p.budget_million > 0
      then round((100.0 * d.disbursed_million / p.budget_million)::numeric, 0)::int
    else 0
  end as disbursed_pct,
  u.progress_pct as latest_progress_pct,
  case
    when u.progress_pct is not null
      then (
        case
          when p.budget_million > 0
            then round((100.0 * d.disbursed_million / p.budget_million)::numeric, 0)::int
          else 0
        end
      ) - u.progress_pct
    else null
  end as gap_pct,
  coalesce(vs.n_sesuai, 0)::int as n_sesuai,
  coalesce(vs.n_tidak_sesuai, 0)::int as n_tidak_sesuai,
  coalesce(vs.n_tidak_sesuai_valid, 0)::int as n_tidak_sesuai_valid,
  (coalesce(vs.n_tidak_sesuai_valid, 0) >= 3 or exists (
    select 1 from finding_quorums q where q.project_id = p.id
  )) as needs_follow_up,
  coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', f.id, 'claimId', f.progress_update_id, 'openedAt', f.opened_at
    ) order by f.opened_at desc, f.id)
    from project_findings f where f.project_id = p.id
  ), '[]'::jsonb) as findings
from projects p
left join lateral (
  select
    coalesce(sum(amount_million) filter (where status = 'cair'), 0) as disbursed_million,
    coalesce(sum(amount_idr) filter (where status = 'cair'), 0) as disbursed_idr
  from disbursements
  where project_id = p.id
) d on true
left join lateral (
  select id, progress_pct
  from progress_updates
  where project_id = p.id
  order by captured_at desc
  limit 1
) u on true
left join lateral (
  select
    count(*) filter (where v.verdict = 'sesuai') as n_sesuai,
    count(*) filter (where v.verdict = 'tidak_sesuai') as n_tidak_sesuai,
    count(distinct v.user_id) filter (
      where v.verdict = 'tidak_sesuai'
        and v.within_geofence = true
        and v.low_accuracy = false
        and pf.created_at <= v.created_at - interval '7 days'
    ) as n_tidak_sesuai_valid
  from verifications v
  join profiles pf on pf.id = v.user_id
  where v.project_id = p.id
    and v.moderation = 'terbit'
    -- Klaim progres baru membuka penilaian baru, jadi hanya suara untuk klaim terbaru yang dihitung.
    and v.progress_update_id is not distinct from u.id
) vs on true;

notify pgrst, 'reload schema';
commit;
