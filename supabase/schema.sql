-- JejakDana PostgreSQL / Supabase Schema v2 (Production Reference)
-- Sesuai Spesifikasi Produk Bagian 8 & 9: RLS aktif, waktu & jarak dihitung server,
-- public_verifications menutup user_id dan koordinat bukti warga dari publik.

create type user_role as enum ('warga', 'perangkat_desa', 'admin');
create type disbursement_status as enum ('rencana', 'cair');
create type verdict as enum ('sesuai', 'tidak_sesuai');
create type mismatch_reason as enum (
  'belum_dibangun',
  'volume_kurang',
  'kualitas_buruk',
  'lokasi_berbeda',
  'lainnya'
);
create type moderation_status as enum ('terbit', 'disembunyikan');

create table villages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  district text not null,
  regency text not null,
  fiscal_year int not null default 2026,
  total_apbdes_idr bigint not null,
  is_demo boolean not null default true,
  created_at timestamptz not null default now()
);

create table profiles (
  id uuid primary key default gen_random_uuid(),
  village_id uuid references villages(id),
  role user_role not null default 'warga',
  display_name text not null,
  email text unique,
  created_at timestamptz not null default now()
);

create table budget_fields (
  id uuid primary key default gen_random_uuid(),
  village_id uuid not null references villages(id) on delete cascade,
  name text not null,
  budget_idr bigint not null,
  project_count int not null default 0
);

create table projects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  village_id uuid not null references villages(id) on delete cascade,
  budget_field_id uuid not null references budget_fields(id),
  title text not null,
  fiscal_year int not null default 2026,
  budget_idr bigint not null check (budget_idr > 0),
  work_type text,
  target_volume numeric check (target_volume > 0),
  volume_unit text,
  target_description text,
  executor_name text not null default 'TPK Desa Contoh Makmur',
  lat double precision not null,
  lng double precision not null,
  geofence_radius_m int not null default 50
);

create table disbursements (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  stage_number int not null,
  label text not null,
  pct numeric not null,
  amount_idr bigint not null,
  status disbursement_status not null default 'rencana',
  disbursed_at timestamptz,
  planned_label text not null
);

create table progress_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  uploaded_by uuid not null references profiles(id),
  progress_pct int not null check (progress_pct between 0 and 100),
  note text not null check (char_length(note) <= 500),
  decrease_reason text,
  photo_path text not null,
  photo_dhash text not null,
  taken_at timestamptz not null default now(),
  lat double precision not null,
  lng double precision not null,
  distance_m real not null,
  within_geofence boolean not null
);

create table verifications (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  progress_update_id uuid not null references progress_updates(id) on delete cascade,
  user_id uuid not null references profiles(id),
  verdict verdict not null,
  reason mismatch_reason,
  note text check (char_length(note) <= 280),
  sign_present boolean not null,
  physical_state text not null check (physical_state in ('belum_ada', 'sebagian', 'selesai')),
  observed_volume numeric check (observed_volume >= 0),
  evidence_path text not null,
  detail_photo_path text not null,
  evidence_dhash text not null,
  evidence_taken_at timestamptz not null default now(),
  evidence_lat double precision not null,
  evidence_lng double precision not null,
  evidence_distance_m real not null,
  evidence_within_geofence boolean not null,
  gps_accuracy_m real not null default 12,
  low_accuracy boolean not null default false,
  moderation moderation_status not null default 'terbit',
  moderation_reason text,
  created_at timestamptz not null default now(),
  unique (progress_update_id, user_id),
  check (verdict = 'sesuai' or reason is not null)
);

create index on verifications (project_id, moderation);
alter table verifications enable row level security;

create table responses (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  uploaded_by uuid not null references profiles(id),
  body text not null check (char_length(body) <= 1000),
  photo_path text,
  created_at timestamptz not null default now()
);
alter table responses enable row level security;
create policy publik_baca_tanggapan on responses for select using (true);

create view public_verifications as
select
  v.id,
  v.project_id,
  v.progress_update_id,
  p.display_name as alias,
  v.verdict,
  v.reason,
  v.note,
  v.sign_present,
  v.physical_state,
  v.observed_volume,
  v.evidence_path,
  v.detail_photo_path,
  v.evidence_distance_m,
  v.evidence_within_geofence,
  v.low_accuracy,
  v.evidence_taken_at,
  v.created_at
from verifications v
join profiles p on p.id = v.user_id
where v.moderation = 'terbit';
