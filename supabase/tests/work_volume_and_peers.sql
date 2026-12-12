-- Run only in a disposable test database after migrations 0001–0008 and seed.sql.
begin;
set local role service_role;
do $$
declare
  r verifications%rowtype;
  m int;
  n int;
begin
  update progress_updates set completed_volume=210,progress_pct=5 where id='prog-cm01-2' returning progress_pct into m;
  assert m=35;
  begin
    update progress_updates set completed_volume=700 where id='prog-cm01-2';
    raise exception 'over target not rejected';
  exception when check_violation then assert sqlerrm='INVALID_VOLUME'; end;
  select * into r from verifications where id='ver-cm01-1';
  r.id:='peer-test'; r.peer_verification_id:='ver-cm01-1'; r.peer_verdict:='berbeda'; r.detail_photo_url:='qa-detail';
  r.content_hash:='qa-a'; r.detail_content_hash:='qa-b'; r.observed_volume:=120;
  begin insert into verifications select r.*; raise exception 'self not rejected';
  exception when check_violation then assert sqlerrm='INVALID_PEER_REPORT'; end;
  r.user_id:='usr-warga-701';
  r.progress_update_id:='prog-cm01-1';
  begin insert into verifications select r.*; raise exception 'old not rejected';
  exception when check_violation then assert sqlerrm='INVALID_PEER_EVIDENCE'; end;
  r.progress_update_id:='prog-cm01-2';
  r.peer_verification_id:='ver-cm01-5';
  begin insert into verifications select r.*; raise exception 'hidden not rejected';
  exception when check_violation then assert sqlerrm='INVALID_PEER_REPORT'; end;
  r.peer_verification_id:='ver-cm01-1';
  r.low_accuracy:=true;
  begin insert into verifications select r.*; raise exception 'low accuracy not rejected';
  exception when check_violation then assert sqlerrm='INVALID_PEER_EVIDENCE'; end;
  r.low_accuracy:=false;
  insert into verifications select r.*;
  select count(*) into n from public_verifications where peer_verification_id='ver-cm01-1' and peer_verdict='berbeda';
  assert n=1;
  r.id:='peer-test-2'; r.user_id:='usr-warga-301';
  begin insert into verifications select r.*; raise exception 'duplicate photo not rejected';
  exception when check_violation then assert sqlerrm='REUSED_EVIDENCE'; end;
  r.user_id:='usr-warga-701'; r.content_hash:='qa-c'; r.detail_content_hash:='qa-d';
  begin insert into verifications select r.*; raise exception 'duplicate account not rejected';
  exception when unique_violation then null; end;
  update verifications set moderation='disembunyikan' where id='ver-cm01-1';
  select count(*) into n from public_verifications where id='peer-test' and peer_verification_id is null and peer_verdict is null and is_peer;
  assert n=1;
  raise notice 'PASS: measurement, limit, self, old, hidden, GPS, reply, photo reuse, account duplicate, moderation';
end;
$$;
rollback;
