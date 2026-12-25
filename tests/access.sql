-- Run after the baseline migration as the administrator of a disposable, empty Supabase
-- project. No account login or external service required. Stop on any error.
-- Everything, including auth fixtures and test helpers, rolls back.
begin;

create function pg_temp.verify(ok boolean, label text) returns void
language plpgsql as $$
begin
  if ok is not true then raise exception 'FAILED: %', label; end if;
end;
$$;

-- Execute with the active test role. A zero-row mutation is tested separately.
create function pg_temp.expect_error(command text, expected text, label text) returns void
language plpgsql security invoker as $$
begin
  begin
    execute command;
  exception when others then
    if sqlstate = expected then return; end if;
    raise;
  end;
  raise exception 'FAILED: % (expected SQLSTATE %)', label, expected;
end;
$$;

create function pg_temp.actor(who uuid) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', who::text, true);
  perform set_config('request.jwt.claims',
    jsonb_build_object('sub', who, 'role', 'authenticated')::text, true);
end;
$$;

-- Two listeners, a shared reciter, another participant and a stranger.
insert into auth.users(id, email, raw_user_meta_data, email_confirmed_at) values
 ('00000000-0000-4000-8000-000000000001','listener-a@example.invalid','{"name":"Listener A"}',now()),
 ('00000000-0000-4000-8000-000000000002','listener-b@example.invalid','{"name":"Listener B"}',now()),
 ('00000000-0000-4000-8000-000000000003','reciter@example.invalid','{"name":"Reciter"}',now()),
 ('00000000-0000-4000-8000-000000000004','peer@example.invalid','{}',now()),
 ('00000000-0000-4000-8000-000000000005','new@example.invalid','{}',null);

select pg_temp.verify((select count(distinct user_code) = 5 from public.profiles
  where email like '%@example.invalid'), 'signup profile and unique code');
select pg_temp.verify((select name = 'new' and not is_verified from public.profiles
  where email = 'new@example.invalid'), 'unconfirmed signup and fallback name');
update auth.users set email_confirmed_at = now(), email = 'stranger@example.invalid'
  where id = '00000000-0000-4000-8000-000000000005';
select pg_temp.verify((select name = 'new' and is_verified from public.profiles
  where email = 'stranger@example.invalid'), 'confirmed email sync preserves name');

select pg_temp.verify((select count(*) = 7 and bool_and(rowsecurity) from pg_tables
  where schemaname = 'public' and tablename in ('profiles','listener_reciters','classes',
    'class_reciters','assignments','mistakes','mistake_occurrences')), 'RLS on every app table');
select pg_temp.verify(not exists (
  select from unnest(array['profiles','listener_reciters','classes','class_reciters',
    'assignments','mistakes','mistake_occurrences']) t
  where has_table_privilege('anon', 'public.' || t, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')
     or has_table_privilege('authenticated', 'public.' || t, 'TRUNCATE,TRIGGER,REFERENCES')
), 'no broad default grants');

set local role anon;
select pg_temp.expect_error('select * from public.profiles','42501','anonymous profile reads');
select pg_temp.expect_error($q$select public.lookup_profile_by_email('reciter@example.invalid')$q$,
  '42501','anonymous lookup');
select pg_temp.expect_error('select public.set_session_clock(null,true,null)','42501','anonymous clock');

set local role authenticated;
select pg_temp.actor('00000000-0000-4000-8000-000000000001');
do $test$
declare
  a uuid := auth.uid();
  b uuid := '00000000-0000-4000-8000-000000000002';
  r uuid := '00000000-0000-4000-8000-000000000003';
  peer uuid := '00000000-0000-4000-8000-000000000004';
  s uuid; other_session uuid; m uuid; part uuid; clock_row jsonb;
begin
  perform pg_temp.verify(current_user = 'authenticated' and
    (select count(*) = 1 from public.profiles), 'only own profile before contacts');
  update public.profiles set name = 'Edited' where id = a;
  perform pg_temp.verify((select name = 'Edited' from public.profiles where id = a), 'edit own name');
  perform pg_temp.expect_error($q$update public.profiles set email = 'other@example.invalid'$q$,
    '42501','identity fields locked');
  perform pg_temp.verify((select id = r and user_code is not null and name = 'Reciter'
    from public.lookup_profile_by_email(' RECITER@example.invalid ')), 'exact normalized email');
  perform pg_temp.verify(not exists(select from public.lookup_profile_by_email('listener-a@example.invalid'))
    and not exists(select from public.lookup_profile_by_email('%@example.invalid')), 'no self or wildcard lookup');
  perform pg_temp.expect_error('insert into public.listener_reciters(listener_id,reciter_id)
    values (auth.uid(),auth.uid())','23514','no self contacts');
  insert into public.listener_reciters(listener_id, reciter_id) values (a,r),(a,peer);
  perform pg_temp.verify((select count(*) = 2 from public.listener_reciters lr
    join public.profiles p on p.id = lr.reciter_id where lr.listener_id = a), 'contact profile joins');
  update public.profiles set name = 'Changed' where id = r;
  perform pg_temp.verify(not found, 'cannot edit a linked profile');

  perform pg_temp.expect_error(format('insert into public.classes(listener_id,teacher_id,date)
    values (%L,%L,current_date)',a,b),'42501','owner columns must agree');
  perform pg_temp.expect_error(format('insert into public.classes(listener_id,teacher_id,date)
    values (%L,%L,current_date)',b,b),'42501','no impersonation');
  insert into public.classes(listener_id, teacher_id, date, day, notes, is_published)
    values (a,a,current_date,'Monday','Synthetic',true) returning id into s;
  perform set_config('qt_test.a_session',s::text,true);
  insert into public.classes(teacher_id,date,is_published) values(a,current_date,false)
    returning id into other_session;
  perform pg_temp.verify((select listener_id = a and active_since is not null and tracked_seconds = 0
    from public.classes where id = other_session), 'legacy owner and clock defaults');
  perform pg_temp.expect_error('update public.classes set tracked_seconds = 99','42501','RPC-only clock');
  clock_row := public.set_session_clock(s,true,null);
  perform pg_temp.verify(clock_row->>'ended_at' is not null and clock_row->>'active_since' is null
    and clock_row ? 'updated_at' and clock_row ? 'tracked_seconds', 'stop clock');
  perform pg_temp.verify(public.set_session_clock(s,true,null) is null
    and public.set_session_clock(s,false,null) is null, 'stale clock mutation');
  perform pg_temp.verify(public.set_session_clock(s,false,(clock_row->>'ended_at')::timestamptz)
    ->>'active_since' is not null, 'resume clock');

  insert into public.class_reciters(class_id,reciter_id) values(s,r),(s,peer),(other_session,peer);
  perform pg_temp.expect_error(format('insert into public.class_reciters(class_id,reciter_id)
    values (%L,%L)',s,b),'42501','must add contact first');
  update public.class_reciters set performance = 'Excellent' where class_id = s and reciter_id = r;
  update public.classes set notes = 'Updated', performance = 'Excellent' where id = s;
  insert into public.assignments(class_id,type,start_surah,end_surah) values(s,'hifz',2,2)
    returning id into part;
  update public.assignments set start_ayah = 1, end_ayah = 4 where id = part;
  insert into public.assignments(class_id,reciter_id,type,start_surah,end_surah)
    values(s,r,'sabqi',3,3),(s,peer,'revision',4,4),(other_session,peer,'hifz',1,1);
  perform pg_temp.expect_error(format('insert into public.assignments(class_id,reciter_id,type,start_surah,end_surah)
    values (%L,%L,''hifz'',2,2)',other_session,r),'23503','wrong personal assignment');

  insert into public.mistakes(reciter_id,surah_number,ayah_number,word_index,word_text,char_index,error_count)
    values(r,2,1,0,'test',null,1) returning id into m;
  perform set_config('qt_test.a_mark',m::text,true);
  perform pg_temp.verify((select listener_id = a from public.mistakes where id = m), 'owner from JWT');
  perform pg_temp.expect_error(format('insert into public.mistakes
    (reciter_id,surah_number,ayah_number,word_index,word_text) values (%L,2,1,0,''test'')',r),
    '23505','one whole-word position per pair');
  insert into public.mistake_occurrences(mistake_id,class_id) values(m,s);
  update public.mistakes set error_count = 2 where id = m and error_count = 1;
  perform pg_temp.verify(found,'optimistic repeat');
  update public.mistakes set error_count = 2 where id = m and error_count = 1;
  perform pg_temp.verify(not found,'stale repeat rejected');
  insert into public.mistake_occurrences(mistake_id,class_id) values(m,s);
  perform pg_temp.expect_error(format('insert into public.mistake_occurrences(mistake_id,class_id)
    values (%L,%L)',m,other_session),'42501','wrong reciter in own session');
  insert into public.mistakes(reciter_id,surah_number,ayah_number,word_index,word_text,char_index)
    values(r,2,1,0,'test',0) returning id into m;
  insert into public.mistake_occurrences(mistake_id,class_id) values(m,s);
  insert into public.mistakes(reciter_id,surah_number,ayah_number,word_index,word_text)
    values(peer,2,1,0,'test') returning id into m;
  insert into public.mistake_occurrences(mistake_id,class_id) values(m,other_session);
end;
$test$;

-- Listener B discovers the same reciter and then records the same location.
select pg_temp.actor('00000000-0000-4000-8000-000000000002');
do $test$
declare
  a uuid := '00000000-0000-4000-8000-000000000001';
  r uuid := '00000000-0000-4000-8000-000000000003';
  sa uuid := current_setting('qt_test.a_session')::uuid;
  ma uuid := current_setting('qt_test.a_mark')::uuid;
  s uuid; m uuid;
begin
  insert into public.listener_reciters(listener_id,reciter_id) values(auth.uid(),r);
  perform pg_temp.verify(not exists(select from public.classes)
    and not exists(select from public.class_reciters) and not exists(select from public.assignments)
    and not exists(select from public.mistakes) and not exists(select from public.mistake_occurrences)
    and not exists(select from public.profiles where id = a), 'adding contact reveals no other history');
  perform pg_temp.expect_error(format('insert into public.mistakes
    (reciter_id,surah_number,ayah_number,word_index,word_text) values (%L,2,1,0,''test'')',r),
    '42501','no new aggregate on contact alone');
  perform pg_temp.expect_error(format('insert into public.class_reciters(class_id,reciter_id)
    values (%L,%L)',sa,r),'42501','no membership writes on other sessions');
  perform pg_temp.verify(public.set_session_clock(sa,true,null) is null, 'foreign clock');
  update public.classes set notes = 'Changed' where id = sa;
  perform pg_temp.verify(not found,'foreign notes');
  delete from public.classes where id = sa;
  perform pg_temp.verify(not found,'foreign session delete');

  insert into public.classes(listener_id,date) values(auth.uid(),current_date) returning id into s;
  perform pg_temp.verify((select teacher_id = auth.uid() from public.classes where id = s),'listener-only insert');
  insert into public.class_reciters(class_id,reciter_id) values(s,r);
  perform pg_temp.expect_error(format('insert into public.mistakes
    (listener_id,reciter_id,surah_number,ayah_number,word_index,word_text)
    values (%L,%L,2,1,1,''test'')',a,r),'42501','cannot forge listener');
  insert into public.mistakes(reciter_id,surah_number,ayah_number,word_index,word_text)
    values(r,2,1,0,'test') returning id into m;
  insert into public.mistake_occurrences(mistake_id,class_id) values(m,s);
  perform pg_temp.verify((select count(*) = 1 and max(error_count) = 1 from public.mistakes
    where reciter_id = r and surah_number = 2 and ayah_number = 1 and word_index = 0
      and char_index is null), 'single listener-local lookup after same mark');
  perform pg_temp.verify((select count(*) = 1 from public.mistake_occurrences)
    and (select count(*) = 1 from public.classes), 'only own history after shared reciter');
  perform pg_temp.expect_error(format('insert into public.mistake_occurrences(mistake_id,class_id)
    values (%L,%L)',ma,s),'42501','other mark in own session');
  perform pg_temp.expect_error(format('insert into public.mistake_occurrences(mistake_id,class_id)
    values (%L,%L)',m,sa),'42501','own mark in other session');
  update public.mistakes set error_count = 8 where id = ma;
  perform pg_temp.verify(not found,'cannot modify another listener mark');
  delete from public.mistake_occurrences where mistake_id = ma;
  perform pg_temp.verify(not found,'cannot delete another listener occurrence');
  delete from public.mistakes where id = ma;
  perform pg_temp.verify(not found,'cannot delete another listener mark');
end;
$test$;

-- The shared reciter sees their own published history across both listeners.
select pg_temp.actor('00000000-0000-4000-8000-000000000003');
do $test$
declare
  sa uuid := current_setting('qt_test.a_session')::uuid;
begin
  perform pg_temp.verify((select count(*) = 2 from public.classes c
    join public.class_reciters cr on cr.class_id = c.id
    join public.profiles p on p.id = c.listener_id where cr.reciter_id = auth.uid()),
    'reciter session and listener joins');
  perform pg_temp.verify((select count(*) = 2 from public.class_reciters)
    and (select performance = 'Excellent' from public.class_reciters where class_id = sa)
    and (select notes = 'Updated' from public.classes where id = sa), 'only own membership and rating');
  perform pg_temp.verify((select count(*) = 2 and bool_and(reciter_id is null or reciter_id = auth.uid())
    from public.assignments), 'shared and own portions only');
  perform pg_temp.verify((select count(*) = 3 and sum(error_count) = 4 from public.mistakes)
    and (select count(*) = 4 from public.mistake_occurrences o
      join public.classes c on c.id = o.class_id join public.mistakes m on m.id = o.mistake_id
      where m.reciter_id = auth.uid() and c.listener_id = m.listener_id), 'own history across listeners');
  update public.class_reciters set performance = 'Good';
  perform pg_temp.verify(not found,'no self-rating');
  update public.assignments set type = 'revision';
  perform pg_temp.verify(not found,'participant cannot edit assignments');
  update public.mistakes set error_count = 7;
  perform pg_temp.verify(not found,'participant cannot edit counts');
  delete from public.mistakes;
  perform pg_temp.verify(not found,'participant cannot delete marks');
  delete from public.mistake_occurrences;
  perform pg_temp.verify(not found,'participant cannot delete occurrences');
  perform pg_temp.verify(public.set_session_clock(sa,true,null) is null,'participant clock denied');
end;
$test$;

select pg_temp.actor('00000000-0000-4000-8000-000000000004');
select pg_temp.verify((select count(*) = 1 from public.classes)
  and (select count(*) = 1 from public.class_reciters)
  and (select count(*) = 2 from public.assignments)
  and not exists(select from public.mistakes) and not exists(select from public.mistake_occurrences),
  'no peer marks or unpublished history');

select pg_temp.actor('00000000-0000-4000-8000-000000000005');
select pg_temp.verify((select count(*) = 1 from public.profiles)
  and not exists(select from public.listener_reciters) and not exists(select from public.classes)
  and not exists(select from public.class_reciters) and not exists(select from public.assignments)
  and not exists(select from public.mistakes) and not exists(select from public.mistake_occurrences),
  'unrelated account sees only own profile');

-- Confirm the client cleanup sequence works and does not erase B's mark.
select pg_temp.actor('00000000-0000-4000-8000-000000000001');
do $test$
declare
  sa uuid := current_setting('qt_test.a_session')::uuid;
  ma uuid := current_setting('qt_test.a_mark')::uuid;
begin
  perform pg_temp.verify((select count(*) = 3 from public.mistakes)
    and (select error_count = 2 from public.mistakes where id = ma), 'listener A still isolated');
  delete from public.mistakes where id = ma and error_count = 2;
  perform pg_temp.verify(found and not exists(select from public.mistake_occurrences where mistake_id = ma),
    'owner delete with occurrence cascade');
  delete from public.mistake_occurrences where class_id = sa;
  perform pg_temp.verify(found,'owner can remove session occurrences');
  delete from public.mistakes where char_index = 0;
  delete from public.classes where id = sa;
  perform pg_temp.verify(found and not exists(select from public.assignments where class_id = sa)
    and not exists(select from public.class_reciters where class_id = sa), 'session child cleanup');
end;
$test$;

select pg_temp.actor('00000000-0000-4000-8000-000000000002');
select pg_temp.verify((select count(*) = 1 from public.mistakes)
  and (select count(*) = 1 from public.mistake_occurrences), 'independent mark survives deletion');
delete from public.listener_reciters where listener_id = auth.uid();
select pg_temp.verify(not exists(select from public.listener_reciters)
  and (select count(*) = 1 from public.classes), 'unlink does not delete historical sessions');
reset role;
rollback;
