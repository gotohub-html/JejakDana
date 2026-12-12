-- JejakDana PostgreSQL / Supabase Schema (Canonical Reference)
-- Selaras dengan supabase/migrations/0001 s.d. 0010.
-- Selaras dengan src/lib/types.ts, data/demo-db.json, dan Spesifikasi Produk Bagian 8 & 9.
-- RLS aktif di semua tabel. Penulisan hanya via server Route Handlers (service_role).
-- View public_verifications menutup user_id, photo_hash, dan koordinat bukti warga dari publik.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Enums
-- ---------------------------------------------------------------------------
do $$ begin
  create type user_role as enum ('warga', 'warga_baru', 'perangkat_desa', 'admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type village_field_key as enum (
    'pembangunan',
    'pemerintahan',
    'pemberdayaan',
    'bencana',
    'pembinaan'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type disbursement_status as enum ('rencana', 'cair');
exception when duplicate_object then null; end $$;

do $$ begin
  create type physical_state as enum ('belum_ada', 'masih_dikerjakan', 'sudah_selesai');
exception when duplicate_object then null; end $$;

do $$ begin
  create type verdict as enum ('sesuai', 'tidak_sesuai');
exception when duplicate_object then null; end $$;

do $$ begin
  create type mismatch_reason as enum (
    'belum_dikerjakan',
    'progres_lebih_rendah',
    'lokasi_berbeda',
    'kualitas_kurang_baik'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type moderation_status as enum ('terbit', 'disembunyikan');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------
create table if not exists villages (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  district text not null,
  regency text not null,
  fiscal_year int not null default 2026,
  total_budget_million numeric not null,
  total_apbdes_idr bigint not null,
  is_demo boolean not null default true,
  last_updated_label text not null default '28 Nov 2026',
  created_at timestamptz not null default now()
);

create table if not exists profiles (
  id text primary key default gen_random_uuid()::text,
  village_id text references villages(id) on delete set null,
  role user_role not null default 'warga',
  display_name text not null,
  role_label text not null default 'Warga',
  email text unique,
  created_at timestamptz not null default now()
);

create table if not exists budget_fields (
  id text primary key default gen_random_uuid()::text,
  village_id text not null references villages(id) on delete cascade,
  field_key village_field_key not null,
  label text not null,
  budget_million numeric not null,
  budget_idr bigint not null,
  share_pct numeric not null,
  project_count int not null default 0,
  note text not null default '',
  sort_order int not null default 0,
  unique (village_id, field_key)
);

create table if not exists projects (
  id text primary key default gen_random_uuid()::text,
  code text not null unique,
  village_id text not null references villages(id) on delete cascade,
  budget_field_id text not null references budget_fields(id) on delete restrict,
  field_key village_field_key not null,
  field_label text not null,
  title text not null,
  location_label text not null,
  fiscal_year int not null default 2026,
  budget_million numeric not null check (budget_million > 0),
  budget_idr bigint not null check (budget_idr > 0),
  work_type text not null,
  target_volume numeric check (target_volume is null or target_volume > 0),
  target_unit text,
  executor_name text not null default 'TPK Desa Contoh Makmur',
  lat double precision not null,
  lng double precision not null,
  map_x numeric not null default 50,
  map_y numeric not null default 50,
  hero_image text not null default '/images/road-concrete.png',
  geofence_radius_m int not null default 50,
  created_at timestamptz not null default now()
);

create index if not exists idx_projects_village_year
  on projects (village_id, fiscal_year);

create table if not exists disbursements (
  id text primary key default gen_random_uuid()::text,
  project_id text not null references projects(id) on delete cascade,
  stage_number int not null,
  label text not null,
  pct numeric not null,
  amount_million numeric not null,
  amount_idr bigint not null,
  status disbursement_status not null default 'rencana',
  disbursed_at timestamptz,
  date_label text not null,
  unique (project_id, stage_number)
);

create index if not exists idx_disbursements_project
  on disbursements (project_id, stage_number);

create table if not exists progress_updates (
  id text primary key default gen_random_uuid()::text,
  project_id text not null references projects(id) on delete cascade,
  uploaded_by text not null references profiles(id),
  progress_pct int not null check (progress_pct between 0 and 100),
  caption text not null check (char_length(caption) <= 500),
  decrease_reason text,
  photo_url text not null,
  photo_hash text not null,
  content_hash text,
  captured_at timestamptz not null default now(),
  captured_at_label text not null,
  lat double precision not null,
  lng double precision not null,
  distance_m real not null,
  within_geofence boolean not null,
  gps_accuracy_m real not null default 12,
  face_blur_applied boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_progress_updates_project_captured
  on progress_updates (project_id, captured_at desc);

create table if not exists verifications (
  id text primary key default gen_random_uuid()::text,
  project_id text not null references projects(id) on delete cascade,
  progress_update_id text references progress_updates(id) on delete set null,
  user_id text not null references profiles(id),
  user_label text not null,
  physical_state physical_state not null,
  verdict verdict not null,
  mismatch_reason mismatch_reason,
  note text not null default '',
  photo_url text not null,
  -- Kolom fakta Alur B; null pada data lama sebelum migrasi 0003.
  detail_photo_url text,
  sign_present boolean,
  observed_volume numeric check (observed_volume is null or observed_volume >= 0),
  photo_hash text not null,
  content_hash text,
  detail_content_hash text,
  evidence_lat double precision not null,
  evidence_lng double precision not null,
  distance_m real not null,
  within_geofence boolean not null,
  gps_accuracy_m real not null default 12,
  low_accuracy boolean not null default false,
  face_blur_applied boolean not null default true,
  moderation moderation_status not null default 'terbit',
  moderation_reason text,
  created_at timestamptz not null default now(),
  created_at_label text not null,
  constraint chk_verdict_reason
    check (verdict = 'sesuai' or mismatch_reason is not null),
  constraint chk_no_selesai_belum_dikerjakan
    check (not (physical_state = 'sudah_selesai' and mismatch_reason = 'belum_dikerjakan')),
  constraint chk_verifications_note_max_280
    check (char_length(note) <= 280),
  constraint chk_verifications_tidak_sesuai_note
    check (verdict = 'sesuai' or char_length(btrim(note)) > 0)
);

create unique index if not exists idx_verifications_one_per_claim
  on verifications (progress_update_id, user_id)
  where progress_update_id is not null;

create unique index if not exists idx_verifications_one_without_claim
  on verifications (project_id, user_id)
  where progress_update_id is null;

create index if not exists idx_verifications_project_moderation
  on verifications (project_id, moderation);

create index if not exists idx_verifications_user_created
  on verifications (user_id, created_at desc);

create table if not exists responses (
  id text primary key default gen_random_uuid()::text,
  project_id text not null references projects(id) on delete cascade,
  uploaded_by text not null references profiles(id),
  author_name text not null,
  author_role text not null,
  message text not null check (char_length(message) <= 1000),
  photo_url text,
  created_at timestamptz not null default now(),
  created_at_label text not null
);

create index if not exists idx_responses_project_created
  on responses (project_id, created_at desc);

create table if not exists device_upload_events (
  id bigserial primary key,
  device_key text not null,
  endpoint text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_device_upload_events_key_created
  on device_upload_events (device_key, created_at desc);

create table if not exists revoked_sessions (
  session_id text primary key,
  expires_at timestamptz not null,
  revoked_at timestamptz not null default now()
);

create index if not exists idx_revoked_sessions_expires
  on revoked_sessions (expires_at);

-- ---------------------------------------------------------------------------
-- 3. Views (Public-safe projections & deterministic analytics)
-- ---------------------------------------------------------------------------
-- 0008: Volume kumulatif dan bukti pembanding warga.
alter table progress_updates
  add column if not exists completed_volume numeric,
  add column if not exists target_volume_snapshot numeric,
  add column if not exists target_unit_snapshot text;

alter table verifications
  add column if not exists peer_verification_id text references verifications(id),
  add column if not exists peer_verdict text;

create index if not exists idx_verifications_peer on verifications(peer_verification_id)
  where peer_verification_id is not null;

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
drop trigger if exists trg_work_volume on progress_updates;
create trigger trg_work_volume before insert or update of completed_volume, target_volume_snapshot, target_unit_snapshot, progress_pct
  on progress_updates for each row execute function validate_work_volume();

create or replace function validate_peer_evidence() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  latest text;
begin
  if new.peer_verification_id is null and new.peer_verdict is null then return new; end if;
  select id into latest from progress_updates where project_id = new.project_id
    order by captured_at desc limit 1;
  if new.peer_verdict is null or new.peer_verdict not in ('menguatkan','berbeda','perkembangan')
     or new.progress_update_id is distinct from latest
     or not new.within_geofence or new.low_accuracy
     or new.content_hash is null or new.detail_content_hash is null or new.detail_photo_url is null
     or new.content_hash = new.detail_content_hash then
    raise exception 'INVALID_PEER_EVIDENCE' using errcode = '23514';
  end if;
  perform 1 from verifications where id = new.peer_verification_id and moderation = 'terbit'
    and user_id <> new.user_id and project_id = new.project_id
    and progress_update_id is not distinct from latest and peer_verification_id is null
    for share;
  if not found then raise exception 'INVALID_PEER_REPORT' using errcode = '23514'; end if;
  if exists (select 1 from verifications where project_id = new.project_id and id <> new.id and
    (content_hash in (new.content_hash, new.detail_content_hash)
     or detail_content_hash in (new.content_hash, new.detail_content_hash))) then
    raise exception 'REUSED_EVIDENCE' using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_peer_evidence on verifications;
create trigger trg_peer_evidence before insert or update of peer_verification_id, peer_verdict
  on verifications for each row execute function validate_peer_evidence();

create or replace view public_verifications as
select
  v.id,
  v.project_id,
  pr.code as project_code,
  v.progress_update_id,
  v.user_label,
  greatest(0, floor(extract(epoch from (v.created_at - pf.created_at)) / 86400)::int) as account_age_days,
  v.physical_state,
  v.verdict,
  v.mismatch_reason,
  v.note,
  v.photo_url,
  v.distance_m,
  v.within_geofence,
  v.low_accuracy,
  v.face_blur_applied,
  v.moderation,
  v.moderation_reason,
  v.created_at,
  v.created_at_label,
  v.sign_present,
  v.observed_volume,
  v.detail_photo_url,
  substr(encode(digest(v.project_id || ':' || v.user_id, 'sha256'), 'hex'), 1, 16) as voter_token,
  parent.id as peer_verification_id,
  case when parent.id is not null then v.peer_verdict end as peer_verdict,
  v.peer_verification_id is not null as is_peer
from verifications v
left join verifications parent on parent.id = v.peer_verification_id and parent.moderation = 'terbit'
join projects pr on pr.id = v.project_id
join profiles pf on pf.id = v.user_id
where v.moderation = 'terbit';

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

create or replace view duplicate_locations as
select
  a.id as project_id,
  a.code as project_code,
  b.id as other_project_id,
  b.code as other_project_code,
  b.fiscal_year as other_year,
  b.title as other_title,
  b.budget_million as other_budget_million,
  b.budget_idr as other_budget_idr
from projects a
join projects b
  on a.id <> b.id
 and a.village_id = b.village_id
 and a.fiscal_year <> b.fiscal_year
 and abs(a.lat - b.lat) < 0.0005
 and abs(a.lng - b.lng) < 0.0005;

create or replace view unit_price_rank as
select
  p.id as project_id,
  p.code as project_code,
  p.work_type,
  p.target_unit,
  round((p.budget_million / p.target_volume)::numeric, 2) as price_per_unit_million,
  (p.budget_idr / p.target_volume)::bigint as price_per_unit_idr,
  count(*) over w as group_size,
  percent_rank() over (w order by (p.budget_million / p.target_volume)) as price_rank
from projects p
where p.target_volume is not null
  and p.target_volume > 0
window w as (partition by p.work_type, p.target_unit);

-- ---------------------------------------------------------------------------
-- 4. Row Level Security (RLS)
-- ---------------------------------------------------------------------------
alter table villages enable row level security;
alter table profiles enable row level security;
alter table budget_fields enable row level security;
alter table projects enable row level security;
alter table disbursements enable row level security;
alter table progress_updates enable row level security;
alter table verifications enable row level security;
alter table responses enable row level security;
alter table device_upload_events enable row level security;
alter table revoked_sessions enable row level security;

do $$ begin
  create policy publik_baca_villages on villages for select using (true);
exception when duplicate_object then null; end $$;

do $$ begin
  create policy publik_baca_budget_fields on budget_fields for select using (true);
exception when duplicate_object then null; end $$;

do $$ begin
  create policy publik_baca_projects on projects for select using (true);
exception when duplicate_object then null; end $$;

do $$ begin
  create policy publik_baca_disbursements on disbursements for select using (true);
exception when duplicate_object then null; end $$;

do $$ begin
  create policy publik_baca_progress_updates on progress_updates for select using (true);
exception when duplicate_object then null; end $$;

do $$ begin
  create policy publik_baca_responses on responses for select using (true);
exception when duplicate_object then null; end $$;

grant select on villages, budget_fields, projects, disbursements, progress_updates, responses to anon, authenticated;
grant select on public_verifications, project_summary, duplicate_locations, unit_price_rank to anon, authenticated;

grant usage on schema public to service_role;
revoke truncate, references, trigger on all tables in schema public from service_role;

grant select, insert, update, delete on
  villages,
  profiles,
  budget_fields,
  projects,
  disbursements,
  progress_updates,
  verifications,
  responses,
  device_upload_events,
  revoked_sessions
to service_role;

grant select on
  public_verifications,
  project_summary,
  duplicate_locations,
  unit_price_rank
to service_role;

grant usage, select on sequence device_upload_events_id_seq to service_role;

-- ---------------------------------------------------------------------------
-- 5. Storage Bucket (`evidence-photos`)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'evidence-photos',
  'evidence-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists publik_baca_foto_bukti on storage.objects;

-- ---------------------------------------------------------------------------
-- 6. Triggers & Rate-Limit RPC (F18)
-- ---------------------------------------------------------------------------
create or replace function enforce_verification_hourly_quota()
returns trigger
language plpgsql
as $$
declare
  recent_count int;
begin
  perform pg_advisory_xact_lock(hashtext('verif_quota:' || new.user_id));

  select count(*)::int
    into recent_count
  from verifications
  where user_id = new.user_id
    and created_at >= coalesce(new.created_at, now()) - interval '1 hour';

  if recent_count >= 5 then
    raise exception 'RATE_LIMIT_ACCOUNT' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_verifications_hourly_quota on verifications;
create trigger trg_verifications_hourly_quota
  before insert on verifications
  for each row
  execute function enforce_verification_hourly_quota();

create or replace function consume_device_upload_quota(
  p_device_key text,
  p_endpoint text,
  p_max_per_hour int default 15
)
returns table (allowed boolean, current_count int)
language plpgsql
as $$
declare
  cnt int;
begin
  perform pg_advisory_xact_lock(hashtext('device_quota:' || p_device_key));

  delete from device_upload_events
  where device_key = p_device_key
    and created_at < now() - interval '2 hours';

  select count(*)::int
    into cnt
  from device_upload_events
  where device_key = p_device_key
    and created_at >= now() - interval '1 hour';

  if cnt < p_max_per_hour then
    insert into device_upload_events (device_key, endpoint)
    values (p_device_key, p_endpoint);
    return query select true, cnt + 1;
  else
    return query select false, cnt;
  end if;
end;
$$;

revoke all on function consume_device_upload_quota(text, text, int) from public, anon, authenticated;
grant execute on function consume_device_upload_quota(text, text, int) to service_role;

create or replace function reset_demo_village_atomic(
  p_village_id text,
  p_payload jsonb
)
returns void
language plpgsql
as $$
begin
  if p_village_id is distinct from 'desa-contoh-makmur' then
    raise exception 'DEMO_RESET_INVALID_VILLAGE' using errcode = 'P0001';
  end if;

  if exists (select 1 from villages where is_demo = false) then
    raise exception 'NON_DEMO_DATA_PRESENT' using errcode = 'P0001';
  end if;

  delete from verifications
  where project_id in (select id from projects where village_id = p_village_id);

  delete from responses
  where project_id in (select id from projects where village_id = p_village_id);

  delete from progress_updates
  where project_id in (select id from projects where village_id = p_village_id);

  delete from disbursements
  where project_id in (select id from projects where village_id = p_village_id);

  delete from projects
  where village_id = p_village_id;

  delete from budget_fields
  where village_id = p_village_id;

  insert into villages (
    id,
    name,
    district,
    regency,
    fiscal_year,
    total_budget_million,
    total_apbdes_idr,
    is_demo,
    last_updated_label
  )
  select
    v.id,
    v.name,
    v.district,
    v.regency,
    coalesce(v.fiscal_year, 2026),
    v.total_budget_million,
    v.total_apbdes_idr,
    coalesce(v.is_demo, true),
    coalesce(v.last_updated_label, '28 Nov 2026')
  from jsonb_to_record(p_payload->'village') as v (
    id text,
    name text,
    district text,
    regency text,
    fiscal_year int,
    total_budget_million numeric,
    total_apbdes_idr bigint,
    is_demo boolean,
    last_updated_label text
  )
  on conflict (id) do update set
    name = excluded.name,
    district = excluded.district,
    regency = excluded.regency,
    fiscal_year = excluded.fiscal_year,
    total_budget_million = excluded.total_budget_million,
    total_apbdes_idr = excluded.total_apbdes_idr,
    is_demo = excluded.is_demo,
    last_updated_label = excluded.last_updated_label;

  insert into profiles (
    id,
    village_id,
    role,
    display_name,
    role_label,
    email,
    created_at
  )
  select
    pf.id,
    pf.village_id,
    coalesce(nullif(pf.role, ''), 'warga')::user_role,
    pf.display_name,
    coalesce(pf.role_label, 'Warga'),
    pf.email,
    coalesce(pf.created_at::timestamptz, now())
  from jsonb_to_recordset(coalesce(p_payload->'profiles', '[]'::jsonb)) as pf (
    id text,
    village_id text,
    role text,
    display_name text,
    role_label text,
    email text,
    created_at text
  )
  on conflict (id) do update set
    village_id = excluded.village_id,
    role = excluded.role,
    display_name = excluded.display_name,
    role_label = excluded.role_label,
    email = excluded.email,
    created_at = excluded.created_at;

  insert into budget_fields (
    id,
    village_id,
    field_key,
    label,
    budget_million,
    budget_idr,
    share_pct,
    project_count,
    note,
    sort_order
  )
  select
    bf.id,
    bf.village_id,
    bf.field_key::village_field_key,
    bf.label,
    bf.budget_million,
    bf.budget_idr,
    bf.share_pct,
    coalesce(bf.project_count, 0),
    coalesce(bf.note, ''),
    coalesce(bf.sort_order, 0)
  from jsonb_to_recordset(coalesce(p_payload->'budget_fields', '[]'::jsonb)) as bf (
    id text,
    village_id text,
    field_key text,
    label text,
    budget_million numeric,
    budget_idr bigint,
    share_pct numeric,
    project_count int,
    note text,
    sort_order int
  );

  insert into projects (
    id,
    code,
    village_id,
    budget_field_id,
    field_key,
    field_label,
    title,
    location_label,
    fiscal_year,
    budget_million,
    budget_idr,
    work_type,
    target_volume,
    target_unit,
    executor_name,
    lat,
    lng,
    map_x,
    map_y,
    hero_image,
    geofence_radius_m
  )
  select
    pr.id,
    pr.code,
    pr.village_id,
    pr.budget_field_id,
    pr.field_key::village_field_key,
    pr.field_label,
    pr.title,
    pr.location_label,
    coalesce(pr.fiscal_year, 2026),
    pr.budget_million,
    pr.budget_idr,
    pr.work_type,
    pr.target_volume,
    pr.target_unit,
    coalesce(pr.executor_name, 'TPK Desa Contoh Makmur'),
    pr.lat,
    pr.lng,
    coalesce(pr.map_x, 50),
    coalesce(pr.map_y, 50),
    coalesce(pr.hero_image, '/images/road-concrete.png'),
    coalesce(pr.geofence_radius_m, 50)
  from jsonb_to_recordset(coalesce(p_payload->'projects', '[]'::jsonb)) as pr (
    id text,
    code text,
    village_id text,
    budget_field_id text,
    field_key text,
    field_label text,
    title text,
    location_label text,
    fiscal_year int,
    budget_million numeric,
    budget_idr bigint,
    work_type text,
    target_volume numeric,
    target_unit text,
    executor_name text,
    lat double precision,
    lng double precision,
    map_x numeric,
    map_y numeric,
    hero_image text,
    geofence_radius_m int
  );

  insert into disbursements (
    id,
    project_id,
    stage_number,
    label,
    pct,
    amount_million,
    amount_idr,
    status,
    disbursed_at,
    date_label
  )
  select
    d.id,
    d.project_id,
    d.stage_number,
    d.label,
    d.pct,
    d.amount_million,
    d.amount_idr,
    coalesce(nullif(d.status, ''), 'rencana')::disbursement_status,
    d.disbursed_at::timestamptz,
    d.date_label
  from jsonb_to_recordset(coalesce(p_payload->'disbursements', '[]'::jsonb)) as d (
    id text,
    project_id text,
    stage_number int,
    label text,
    pct numeric,
    amount_million numeric,
    amount_idr bigint,
    status text,
    disbursed_at text,
    date_label text
  );

  insert into progress_updates (
    id,
    project_id,
    uploaded_by,
    progress_pct,
    caption,
    decrease_reason,
    photo_url,
    photo_hash,
    content_hash,
    captured_at,
    captured_at_label,
    lat,
    lng,
    distance_m,
    within_geofence,
    gps_accuracy_m,
    face_blur_applied
  )
  select
    pu.id,
    pu.project_id,
    pu.uploaded_by,
    pu.progress_pct,
    pu.caption,
    pu.decrease_reason,
    pu.photo_url,
    pu.photo_hash,
    pu.content_hash,
    coalesce(pu.captured_at::timestamptz, now()),
    pu.captured_at_label,
    pu.lat,
    pu.lng,
    pu.distance_m,
    pu.within_geofence,
    coalesce(pu.gps_accuracy_m, 12),
    coalesce(pu.face_blur_applied, true)
  from jsonb_to_recordset(coalesce(p_payload->'progress_updates', '[]'::jsonb)) as pu (
    id text,
    project_id text,
    uploaded_by text,
    progress_pct int,
    caption text,
    decrease_reason text,
    photo_url text,
    photo_hash text,
    content_hash text,
    captured_at text,
    captured_at_label text,
    lat double precision,
    lng double precision,
    distance_m real,
    within_geofence boolean,
    gps_accuracy_m real,
    face_blur_applied boolean
  );

  insert into verifications (
    id,
    project_id,
    progress_update_id,
    user_id,
    user_label,
    physical_state,
    verdict,
    mismatch_reason,
    note,
    photo_url,
    detail_photo_url,
    sign_present,
    observed_volume,
    photo_hash,
    content_hash,
    detail_content_hash,
    evidence_lat,
    evidence_lng,
    distance_m,
    within_geofence,
    gps_accuracy_m,
    low_accuracy,
    face_blur_applied,
    moderation,
    moderation_reason,
    created_at,
    created_at_label
  )
  select
    vr.id,
    vr.project_id,
    vr.progress_update_id,
    vr.user_id,
    vr.user_label,
    vr.physical_state::physical_state,
    vr.verdict::verdict,
    nullif(vr.mismatch_reason, '')::mismatch_reason,
    coalesce(vr.note, ''),
    vr.photo_url,
    vr.detail_photo_url,
    vr.sign_present,
    vr.observed_volume,
    vr.photo_hash,
    vr.content_hash,
    vr.detail_content_hash,
    vr.evidence_lat,
    vr.evidence_lng,
    vr.distance_m,
    vr.within_geofence,
    coalesce(vr.gps_accuracy_m, 12),
    coalesce(vr.low_accuracy, false),
    coalesce(vr.face_blur_applied, true),
    coalesce(nullif(vr.moderation, ''), 'terbit')::moderation_status,
    vr.moderation_reason,
    coalesce(vr.created_at::timestamptz, now()),
    vr.created_at_label
  from jsonb_to_recordset(coalesce(p_payload->'verifications', '[]'::jsonb)) as vr (
    id text,
    project_id text,
    progress_update_id text,
    user_id text,
    user_label text,
    physical_state text,
    verdict text,
    mismatch_reason text,
    note text,
    photo_url text,
    detail_photo_url text,
    sign_present boolean,
    observed_volume numeric,
    photo_hash text,
    content_hash text,
    detail_content_hash text,
    evidence_lat double precision,
    evidence_lng double precision,
    distance_m real,
    within_geofence boolean,
    gps_accuracy_m real,
    low_accuracy boolean,
    face_blur_applied boolean,
    moderation text,
    moderation_reason text,
    created_at text,
    created_at_label text
  );

  insert into responses (
    id,
    project_id,
    uploaded_by,
    author_name,
    author_role,
    message,
    photo_url,
    created_at,
    created_at_label
  )
  select
    rp.id,
    rp.project_id,
    rp.uploaded_by,
    rp.author_name,
    rp.author_role,
    rp.message,
    rp.photo_url,
    coalesce(rp.created_at::timestamptz, now()),
    rp.created_at_label
  from jsonb_to_recordset(coalesce(p_payload->'responses', '[]'::jsonb)) as rp (
    id text,
    project_id text,
    uploaded_by text,
    author_name text,
    author_role text,
    message text,
    photo_url text,
    created_at text,
    created_at_label text
  );
end;
$$;

revoke all on function reset_demo_village_atomic(text, jsonb) from public, anon, authenticated;
grant execute on function reset_demo_village_atomic(text, jsonb) to service_role;

-- 0010: Citizen resolution and project routes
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
