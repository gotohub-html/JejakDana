-- Hanya untuk database lokal sementara berisi seed.sql sesudah migrasi 0010.
-- Amati status sebelum dan sesudah pembaruan. Semua perubahan dibatalkan.
begin;
set local role service_role;
do $$
declare
  original progress_updates%rowtype;
  old_count int;
  before_summary project_summary%rowtype;
  after_summary project_summary%rowtype;
  finding uuid;
  citizen verifications%rowtype;
begin
  select * into strict original from progress_updates where id='prog-cm01-2';
  select * into strict before_summary from project_summary where project_code='CM-01';
  assert before_summary.n_tidak_sesuai_valid = 0 and before_summary.needs_follow_up;
  -- A separate two-photo fixture for testing counters on a newer standard.
  update verifications set detail_photo_url='qa-detail-'||id where id in ('ver-cm01-1','ver-cm01-2','ver-cm01-3');
  select * into strict before_summary from project_summary where project_code='CM-01';
  if before_summary.n_tidak_sesuai_valid <> 3 or before_summary.latest_progress_pct <> 30 then
    raise exception 'Gunakan data contoh CM-01 yang belum diubah.';
  end if;
  select count(*) into old_count from public_verifications
    where progress_update_id=original.id;
  assert before_summary.needs_follow_up;
  select id into strict finding from project_findings where progress_update_id=original.id;
  original.id := 'qa-repeat-cm01';
  original.captured_at := original.captured_at + interval '14 days';
  original.captured_at_label := '04 Des 2026 09:42 WIB';
  insert into progress_updates select original.*;
  select * into strict after_summary from project_summary where project_code='CM-01';
  assert before_summary.latest_progress_pct = after_summary.latest_progress_pct;
  assert after_summary.n_tidak_sesuai_valid = 0;
  assert after_summary.needs_follow_up;
  assert after_summary.findings = before_summary.findings;
  assert old_count = (select count(*) from public_verifications where progress_update_id='prog-cm01-2');
  raise notice 'Progres: % ke %. Suara sah: % ke %. Tindak lanjut: % ke %. Riwayat: %.',
    before_summary.latest_progress_pct, after_summary.latest_progress_pct,
    before_summary.n_tidak_sesuai_valid, after_summary.n_tidak_sesuai_valid,
    before_summary.needs_follow_up, after_summary.needs_follow_up, old_count;
  insert into responses(id,project_id,uploaded_by,author_name,author_role,message,created_at_label,finding_id)
  values ('qa-reply',original.project_id,original.uploaded_by,'Desa','Desa','Kondisi akan diperiksa ulang.','Uji',finding);
  assert (select needs_follow_up from project_summary where project_code='CM-01');
  begin
    update responses set project_id='proj-cm-03' where id='qa-reply';
    raise exception 'Jawaban lintas proyek tidak ditolak';
  exception when foreign_key_violation then null;
  end;
  update verifications set moderation='disembunyikan' where id='ver-cm01-1';
  assert not (select needs_follow_up from project_summary where project_code='CM-01');
  assert (select findings from project_summary where project_code='CM-01') = before_summary.findings;
  update verifications set moderation='terbit' where id='ver-cm01-1';
  assert (select needs_follow_up from project_summary where project_code='CM-01');
  assert (select findings from project_summary where project_code='CM-01') = before_summary.findings;
  original.id := 'qa-complete-cm01';
  original.captured_at := original.captured_at + interval '1 day';
  original.progress_pct := 100;
  original.completed_volume := original.target_volume_snapshot;
  insert into progress_updates select original.*;
  select * into strict after_summary from project_summary where project_code='CM-01';
  assert after_summary.latest_progress_pct = 100 and after_summary.n_tidak_sesuai_valid = 0;
  assert after_summary.needs_follow_up and after_summary.findings = before_summary.findings;
  -- A separate round without an official update can reach quorum as well.
  for citizen in select * from verifications where id in ('ver-cm01-1','ver-cm01-2','ver-cm01-3') loop
    citizen.id := 'qa-' || citizen.id;
    citizen.progress_update_id := null;
    citizen.project_id := 'proj-cm-07';
    insert into verifications select citizen.*;
  end loop;
  assert (select needs_follow_up from project_summary where project_code='CM-07');
  assert (select count(*) from project_findings where project_id='proj-cm-07' and progress_update_id is null) = 1;
end;
$$;
rollback;
