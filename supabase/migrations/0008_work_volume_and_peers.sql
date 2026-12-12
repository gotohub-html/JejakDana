begin;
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
begin
  select target_volume, lower(trim(target_unit)) into target, unit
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
       or (new.content_hash is not null and target > 0 and unit not in ('', 'paket')
           and not (target = 1 and unit = 'unit')) then
      raise exception 'MISSING_VOLUME' using errcode = '23514';
    end if;
    return new;
  end if;
  if target is null or target <= 0 or unit is null or unit in ('','paket')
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

-- Salin hanya ukuran yang tertulis pada laporan contoh CM-01.
update progress_updates u set completed_volume = 180, target_volume_snapshot = 600, target_unit_snapshot = 'm'
from projects p join villages d on d.id = p.village_id
where u.project_id = p.id and d.is_demo and p.code = 'CM-01' and p.target_volume = 600 and p.target_unit = 'm'
  and u.id = 'prog-cm01-2' and u.progress_pct = 30 and u.completed_volume is null
  and u.caption like 'Pengecoran segmen pertama sepanjang 180 meter dari target 600 meter%';
notify pgrst, 'reload schema';
commit;
