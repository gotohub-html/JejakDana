-- Migrasi 0005: Integritas F10, batas unggahan atomik F18, revokasi sesi persisten,
-- pemisahan hash berkas vs dHash, migrasi URL privat, dan voter_token anonim.

-- 1. F10: Batas catatan warga maksimal 280 karakter & wajib non-kosong untuk tidak_sesuai
update verifications
set note = left(note, 280)
where char_length(note) > 280;

do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'verifications'::regclass
      and contype = 'c'
      and (
        conname = 'verifications_note_check'
        or pg_get_constraintdef(oid) ~* '\mnote\M'
      )
  loop
    execute format('alter table verifications drop constraint if exists %I', c.conname);
  end loop;
end $$;

alter table verifications
  drop constraint if exists chk_verifications_note_max_280,
  drop constraint if exists chk_verifications_tidak_sesuai_note;

alter table verifications
  add constraint chk_verifications_note_max_280
    check (char_length(note) <= 280),
  add constraint chk_verifications_tidak_sesuai_note
    check (verdict = 'sesuai' or char_length(btrim(note)) > 0);

-- 2. Keamanan #5: Pisahkan hash isi berkas (SHA-256) dari dHash visual (photo_hash)
alter table progress_updates
  add column if not exists content_hash text;

alter table verifications
  add column if not exists content_hash text,
  add column if not exists detail_content_hash text;

-- 3. Keamanan #4: Migrasi URL publik bucket evidence-photos ke proxy /api/evidence
update progress_updates
set photo_url = '/api/evidence?path=' || regexp_replace(
  photo_url,
  '^https?://[^/]+/storage/v1/object/public/evidence-photos/',
  ''
)
where photo_url ~ '^https?://[^/]+/storage/v1/object/public/evidence-photos/(.+)$';

update verifications
set photo_url = '/api/evidence?path=' || regexp_replace(
  photo_url,
  '^https?://[^/]+/storage/v1/object/public/evidence-photos/',
  ''
)
where photo_url ~ '^https?://[^/]+/storage/v1/object/public/evidence-photos/(.+)$';

update verifications
set detail_photo_url = '/api/evidence?path=' || regexp_replace(
  detail_photo_url,
  '^https?://[^/]+/storage/v1/object/public/evidence-photos/',
  ''
)
where detail_photo_url is not null
  and detail_photo_url ~ '^https?://[^/]+/storage/v1/object/public/evidence-photos/(.+)$';

update responses
set photo_url = '/api/evidence?path=' || regexp_replace(
  photo_url,
  '^https?://[^/]+/storage/v1/object/public/evidence-photos/',
  ''
)
where photo_url is not null
  and photo_url ~ '^https?://[^/]+/storage/v1/object/public/evidence-photos/(.+)$';

-- 4. Keamanan #6: Tambah voter_token anonim per proyek pada public_verifications (kolom ke-23)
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
  substr(encode(digest(v.project_id || ':' || v.user_id, 'sha256'), 'hex'), 1, 16) as voter_token
from verifications v
join projects pr on pr.id = v.project_id
join profiles pf on pf.id = v.user_id
where v.moderation = 'terbit';

grant select on public_verifications to anon, authenticated;

-- 5. F18: Trigger atomik kuota 5 verifikasi per jam per akun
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

-- 6. F18: Tabel dan RPC rate limit unggahan per perangkat (15/jam)
create table if not exists device_upload_events (
  id bigserial primary key,
  device_key text not null,
  endpoint text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_device_upload_events_key_created
  on device_upload_events (device_key, created_at desc);

alter table device_upload_events enable row level security;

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

-- 7. Keamanan #3: Tabel pencabutan sesi persisten lintas instans
create table if not exists revoked_sessions (
  session_id text primary key,
  expires_at timestamptz not null,
  revoked_at timestamptz not null default now()
);

create index if not exists idx_revoked_sessions_expires
  on revoked_sessions (expires_at);

alter table revoked_sessions enable row level security;
