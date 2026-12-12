-- Menjadikan bucket evidence-photos privat, menghapus akses baca publik langsung,
-- dan menghitung umur akun kuorum 7 hari terhadap tanggal laporan (v.created_at).

update storage.buckets
set public = false
where id = 'evidence-photos';

drop policy if exists publik_baca_foto_bukti on storage.objects;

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
        and pf.created_at <= v.created_at - interval '7 days'
    ) as n_tidak_sesuai_valid
  from verifications v
  join profiles pf on pf.id = v.user_id
  where v.project_id = p.id
    and v.moderation = 'terbit'
    -- Klaim progres baru membuka penilaian baru, jadi hanya suara untuk klaim terbaru yang dihitung.
    and v.progress_update_id is not distinct from u.id
) vs on true;
