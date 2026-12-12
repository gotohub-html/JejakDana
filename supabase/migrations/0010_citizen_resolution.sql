begin;
-- Only project data supplies a route. A demo line is never inferred for a real village.
alter table public.projects add column if not exists route_points jsonb,
  add column if not exists demo_route boolean not null default false;
create or replace function public.validate_project_route() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare point jsonb;
begin
  if new.id='proj-cm-01' and new.code='CM-01' and new.work_type='jalan_rabat_beton'
    and new.target_volume=600 and new.target_unit='m'
    and new.lat=-7.0512 and new.lng=110.4381
    and exists(select 1 from villages where id=new.village_id and is_demo) then
    if new.route_points is null then
      new.route_points := '[{"lat":-7.0512,"lng":110.4381},{"lat":-7.045804,"lng":110.4381}]';
      new.demo_route := true;
    end if;
  elsif new.demo_route then
    raise exception 'INVALID_DEMO_ROUTE' using errcode='23514';
  end if;
  if new.route_points is null then return new; end if;
  if jsonb_typeof(new.route_points)<>'array' or jsonb_array_length(new.route_points) not between 2 and 500 then
    raise exception 'INVALID_PROJECT_ROUTE' using errcode='23514';
  end if;
  for point in select value from jsonb_array_elements(new.route_points) loop
    if jsonb_typeof(point->'lat') is distinct from 'number' or jsonb_typeof(point->'lng') is distinct from 'number'
      or (point->>'lat')::numeric not between -90 and 90 or (point->>'lng')::numeric not between -180 and 180 then
      raise exception 'INVALID_ROUTE_POINT' using errcode='23514';
    end if;
  end loop;
  return new;
end;
$$;
drop trigger if exists trg_validate_route on public.projects;
create trigger trg_validate_route before insert or update of route_points, demo_route, village_id, lat, lng
  on public.projects for each row execute function public.validate_project_route();
update public.projects p set route_points=null from public.villages d
  where p.village_id=d.id and d.is_demo and p.id='proj-cm-01' and p.route_points is null;

alter table public.verifications add column if not exists resolution_finding_id uuid,
  add column if not exists resolution_verdict text;
do $$ begin
  alter table public.verifications add constraint resolution_same_project
    foreign key(project_id,resolution_finding_id) references public.project_findings(project_id,id);
exception when duplicate_object then null; end $$;
create index if not exists idx_resolution_check on public.verifications(resolution_finding_id,progress_update_id)
  where resolution_finding_id is not null;

-- Never mix one-photo history and two-photo reports. Preserve existing findings
-- and the original historical finding on a fresh import of the demonstration.
create or replace view public.finding_sources as
select v.*, (nullif(v.detail_photo_url,'') is not null and v.detail_photo_url<>v.photo_url) as two_photos
from public.verifications v join public.profiles pf on pf.id=v.user_id
where v.moderation='terbit' and v.verdict='tidak_sesuai' and v.within_geofence and not v.low_accuracy
  and pf.created_at<=v.created_at-interval '7 days';

create or replace view public.finding_quorums as
select v.project_id,v.progress_update_id,
  (array_agg(v.created_at order by v.created_at,v.id))[3] as reached_at
from public.finding_sources v
where v.two_photos or (
  v.project_id='proj-cm-01' and v.progress_update_id='prog-cm01-2'
  and v.id in ('ver-cm01-1','ver-cm01-2','ver-cm01-3')
  and exists(select 1 from public.projects p join public.villages d on d.id=p.village_id
    where p.id=v.project_id and d.is_demo))
group by v.project_id, v.progress_update_id, v.two_photos
having count(distinct v.user_id)>=3;

create or replace view public.finding_support as
select f.id, count(*) filter(where v.two_photos)>=3 or
       count(*) filter(where not v.two_photos)>=3 as supported
from public.project_findings f left join public.finding_sources v
  on v.project_id=f.project_id and v.progress_update_id is not distinct from f.progress_update_id
group by f.id;

-- Recompute the decision from published, validated checks so moderation can reopen it.
create or replace view public.finding_decisions as
with checks as (
  select v.resolution_finding_id as finding_id, v.progress_update_id as claim_id,
    count(distinct v.user_id) filter(where v.resolution_verdict='teratasi') as confirmations,
    count(*) filter(where v.resolution_verdict='masih_ada') as objections,
    array_agg(v.id order by v.created_at, v.id) as check_ids,
    (array_agg(v.created_at order by v.created_at, v.id) filter(where v.resolution_verdict='teratasi'))[3] as third_at
  from public.verifications v
  where v.resolution_finding_id is not null and v.moderation='terbit'
  group by v.resolution_finding_id,v.progress_update_id
), evaluated as (
  select c.*, u.captured_at,
    not exists (
      select 1 from public.finding_sources src
      where src.project_id=f.project_id and src.progress_update_id is not distinct from f.progress_update_id
      and not exists (
        select 1 from public.verifications r where r.id=any(c.check_ids) and r.resolution_verdict='teratasi'
          and power((r.evidence_lat-src.evidence_lat)*111195,2)
            +power((r.evidence_lng-src.evidence_lng)*111195*cos(radians(src.evidence_lat)),2)<=2500
      )
    ) as covered,
    exists(select 1 from public.finding_sources other where other.progress_update_id=c.claim_id and other.two_photos) as disputed
  from checks c join public.project_findings f on f.id=c.finding_id
  join public.progress_updates u on u.id=c.claim_id
), ranked as (
  select e.*, (e.confirmations>=3 and e.objections=0 and e.covered and not e.disputed) as closed
  from evaluated e
)
select distinct on (finding_id) * from ranked
order by finding_id,closed desc,captured_at desc,claim_id;

revoke all on public.finding_sources,public.finding_quorums,public.finding_support,public.finding_decisions from public,anon,authenticated;
grant select on public.finding_sources,public.finding_quorums,public.finding_support,public.finding_decisions to service_role;

create or replace function public.validate_resolution_check() returns trigger
language plpgsql set search_path=public,pg_temp as $$
declare f project_findings%rowtype;
begin
  if new.resolution_finding_id is null and new.resolution_verdict is null then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('finding:'||new.project_id,0));
  select * into f from project_findings where id=new.resolution_finding_id and project_id=new.project_id;
  if not found or new.resolution_verdict is null or new.resolution_verdict not in ('teratasi','masih_ada')
     or new.peer_verification_id is not null or new.peer_verdict is not null
     or not exists(select 1 from finding_support where id=f.id and supported)
     or exists(select 1 from finding_decisions where finding_id=f.id and closed)
     or not exists(select 1 from responses where finding_id=f.id and nullif(photo_url,'') is not null
       and created_at>=f.opened_at and created_at<=new.created_at)
     or new.progress_update_id is distinct from (select id from progress_updates where project_id=f.project_id
       order by captured_at desc limit 1)
     or not exists(select 1 from progress_updates where id=new.progress_update_id and project_id=f.project_id
       and captured_at>f.opened_at and captured_at<=new.created_at and id is distinct from f.progress_update_id
       and within_geofence and gps_accuracy_m<=100)
    then raise exception 'STALE_RESOLUTION' using errcode='23514'; end if;
  if not exists(select 1 from profiles where id=new.user_id and role in ('warga','warga_baru')
      and created_at<=new.created_at-interval '7 days')
    or exists(select 1 from verifications where project_id=f.project_id and user_id=new.user_id
      and progress_update_id is not distinct from f.progress_update_id and verdict='tidak_sesuai')
    then raise exception 'INDEPENDENT_REVIEW_REQUIRED' using errcode='23514'; end if;
  if not new.within_geofence or new.low_accuracy or new.gps_accuracy_m>100
     or nullif(new.detail_photo_url,'') is null or new.photo_url=new.detail_photo_url
     or nullif(new.content_hash,'') is null or nullif(new.detail_content_hash,'') is null
     or new.content_hash=new.detail_content_hash
     or (new.resolution_verdict='teratasi' and (new.verdict<>'sesuai' or new.physical_state='belum_ada'))
     or not exists(select 1 from finding_sources src where src.project_id=f.project_id
       and src.progress_update_id is not distinct from f.progress_update_id
       and power((new.evidence_lat-src.evidence_lat)*111195,2)
         +power((new.evidence_lng-src.evidence_lng)*111195*cos(radians(src.evidence_lat)),2)<=2500)
    then raise exception 'INVALID_RESOLUTION_EVIDENCE' using errcode='23514'; end if;
  if exists(select 1 from verifications where project_id=new.project_id and id<>new.id and
      (content_hash in (new.content_hash,new.detail_content_hash)
       or detail_content_hash in (new.content_hash,new.detail_content_hash)))
    or exists(select 1 from progress_updates where project_id=new.project_id and
      content_hash in (new.content_hash,new.detail_content_hash))
    then raise exception 'REUSED_EVIDENCE' using errcode='23514'; end if;
  return new;
end;
$$;
drop trigger if exists trg_resolution_check on public.verifications;
create trigger trg_resolution_check before insert or update of resolution_finding_id,resolution_verdict
  on public.verifications for each row execute function public.validate_resolution_check();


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
  (coalesce(vs.n_tidak_sesuai_valid,0)>=3 or coalesce(history.active,false)) as needs_follow_up,
  coalesce(history.items,'[]'::jsonb) as findings
from projects p
left join lateral (
  select bool_or(s.supported and not coalesce(c.closed,false)) as active,
    jsonb_agg(jsonb_build_object(
      'id',f.id,'claimId',f.progress_update_id,'openedAt',f.opened_at,
      'reviewClaimId',c.claim_id,'checkIds',coalesce(c.check_ids,array[]::text[]),
      'confirmations',coalesce(c.confirmations,0),'objections',coalesce(c.objections,0),
      'disputed',coalesce(c.disputed,false),'covered',coalesce(c.covered,false),
      'closedAt',case when s.supported and c.closed then c.third_at end
    ) order by f.opened_at desc,f.id) as items
  from project_findings f join finding_support s on s.id=f.id
  left join finding_decisions c on c.finding_id=f.id
  where f.project_id=p.id
) history on true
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
        and nullif(v.detail_photo_url,'') is not null and v.detail_photo_url<>v.photo_url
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
