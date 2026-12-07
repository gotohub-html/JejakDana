-- JejakDana PostgreSQL / Supabase Schema (Canonical Reference)
-- Identik dengan supabase/migrations/0001_init_jejakdana.sql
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
  note text not null default '' check (char_length(note) <= 400),
  photo_url text not null,
  -- Kolom fakta Alur B; null pada data lama sebelum migrasi 0003.
  detail_photo_url text,
  sign_present boolean,
  observed_volume numeric check (observed_volume is null or observed_volume >= 0),
  photo_hash text not null,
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
  constraint chk_no_belum_ada_sesuai
    check (not (physical_state = 'belum_ada' and verdict = 'sesuai')),
  constraint chk_no_selesai_belum_dikerjakan
    check (not (physical_state = 'sudah_selesai' and mismatch_reason = 'belum_dikerjakan'))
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

-- ---------------------------------------------------------------------------
-- 3. Views (Public-safe projections & deterministic analytics)
-- ---------------------------------------------------------------------------
create or replace view public_verifications as
select
  v.id,
  v.project_id,
  pr.code as project_code,
  v.progress_update_id,
  v.user_label,
  greatest(0, floor(extract(epoch from (now() - pf.created_at)) / 86400)::int) as account_age_days,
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
  v.detail_photo_url
from verifications v
join projects pr on pr.id = v.project_id
join profiles pf on pf.id = v.user_id
where v.moderation = 'terbit';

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
  coalesce(vs.n_tidak_sesuai_valid, 0) >= 3 as needs_follow_up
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
        and pf.created_at <= now() - interval '7 days'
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

-- ---------------------------------------------------------------------------
-- 5. Storage Bucket (`evidence-photos`)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'evidence-photos',
  'evidence-photos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

do $$ begin
  create policy publik_baca_foto_bukti
    on storage.objects for select
    using (bucket_id = 'evidence-photos');
exception when duplicate_object then null; end $$;
