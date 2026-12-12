-- Migrasi 0007: Reset desa demo atomik terbatas desa demo, pengetatan izin service_role,
-- dan penguatan hak eksekusi RPC.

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

revoke truncate, references, trigger on all tables in schema public from service_role;

grant usage on schema public to service_role;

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

revoke all on function consume_device_upload_quota(text, text, int) from public, anon, authenticated;
grant execute on function consume_device_upload_quota(text, text, int) to service_role;

revoke all on function reset_demo_village_atomic(text, jsonb) from public, anon, authenticated;
grant execute on function reset_demo_village_atomic(text, jsonb) to service_role;
