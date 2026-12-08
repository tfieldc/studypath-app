-- StudyPath row-level security tests.
-- Run in the Supabase SQL editor. Every row returned should have ok = true.
-- Everything happens inside a transaction that is rolled back, so no data is left behind.

begin;
create table public.rls_t(n int, test text, ok boolean);
grant all on public.rls_t to public;

insert into auth.users (id, instance_id, email, aud, role, raw_user_meta_data) values
 ('aaaaaaaa-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000000','a@test.local','authenticated','authenticated','{"name":"Student A"}'),
 ('aaaaaaaa-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000000','b@test.local','authenticated','authenticated','{"name":"Parent B"}'),
 ('aaaaaaaa-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000000','c@test.local','authenticated','authenticated','{"name":"Stranger C"}');

-- ===== Student A sets up data =====
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}',true);
set local role authenticated;
insert into subjects(id,owner_id,name) values ('11111111-1111-1111-1111-111111111111',auth.uid(),'Maths');
insert into topics(id,subject_id,name,note) values ('22222222-2222-2222-2222-222222222222','11111111-1111-1111-1111-111111111111','Fractions','SECRET note');
insert into assessments(subject_id,name,score,max_score) values ('11111111-1111-1111-1111-111111111111','Quiz',8,10);
insert into grants(id,owner_id,invite_label,invite_code,role) values ('33333333-3333-3333-3333-333333333333',auth.uid(),'B parent','testcode1','parent');
insert into grant_subjects values ('33333333-3333-3333-3333-333333333333','11111111-1111-1111-1111-111111111111');
insert into grants(id,owner_id,invite_label,invite_code,role) values ('44444444-4444-4444-4444-444444444444',auth.uid(),'self','testcode3','tutor');
insert into grants(id,owner_id,invite_label,invite_code,role,created_at) values ('55555555-5555-5555-5555-555555555555',auth.uid(),'old','testold','parent',now()-interval '15 days');
do $$ begin
  begin perform accept_invite('testcode3'); insert into rls_t values (1,'A cannot accept own invite',false);
  exception when others then insert into rls_t values (1,'A cannot accept own invite',true); end;
end $$;
insert into rls_t select 2,'A sees own subject',(select count(*) from subjects where owner_id=auth.uid())=1;

-- ===== Parent B, before accepting =====
reset role;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}',true);
set local role authenticated;
insert into rls_t select 3,'B sees nothing before accepting',(select count(*) from subjects)=0 and (select count(*) from topics)=0 and (select count(*) from assessments)=0;
select accept_invite('testcode1');
insert into rls_t select 4,'B can see shared subject after accepting',(select count(*) from subjects)=1;
insert into rls_t select 5,'B cannot read raw topics table (notes stay hidden)',(select count(*) from topics)=0;
insert into rls_t select 6,'Shared view includes topic but never the note',position('Fractions' in get_shared_with_me()::text)>0 and position('SECRET' in get_shared_with_me()::text)=0 and position('note' in get_shared_with_me()::text)=0;
with u as (update topics set name='hacked' returning 1) insert into rls_t select 7,'B cannot edit A topics',(select count(*) from u)=0;
with u as (update subjects set name='hacked' returning 1) insert into rls_t select 8,'B cannot edit A subjects',(select count(*) from u)=0;
with d as (delete from subjects returning 1) insert into rls_t select 9,'B cannot delete A subjects',(select count(*) from d)=0;
do $$ begin
  begin insert into topics(subject_id,name) values ('11111111-1111-1111-1111-111111111111','injected'); insert into rls_t values (10,'B cannot add topics to A subject',false);
  exception when others then insert into rls_t values (10,'B cannot add topics to A subject',true); end;
  begin insert into grants(owner_id,invite_label,role) values ('aaaaaaaa-0000-0000-0000-000000000001','forged','parent'); insert into rls_t values (11,'B cannot create grants for A',false);
  exception when others then insert into rls_t values (11,'B cannot create grants for A',true); end;
  begin perform accept_invite('testold'); insert into rls_t values (12,'Expired invite is rejected',false);
  exception when others then insert into rls_t values (12,'Expired invite is rejected',true); end;
  begin perform accept_invite('testcode1'); insert into rls_t values (13,'Used invite cannot be reused',false);
  exception when others then insert into rls_t values (13,'Used invite cannot be reused',true); end;
end $$;
with u as (update grants set status='active', role='tutor' returning 1) insert into rls_t select 14,'B cannot change grants',(select count(*) from u)=0;

-- ===== Student A removes access =====
reset role;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}',true);
set local role authenticated;
update grants set status='revoked' where id='33333333-3333-3333-3333-333333333333';

-- ===== Parent B after removal, and stranger C =====
reset role;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-0000-0000-0000-000000000002","role":"authenticated"}',true);
set local role authenticated;
insert into rls_t select 15,'B loses all access after removal',(select count(*) from subjects)=0 and jsonb_array_length(get_shared_with_me())=0;

reset role;
select set_config('request.jwt.claims','{"sub":"aaaaaaaa-0000-0000-0000-000000000003","role":"authenticated"}',true);
set local role authenticated;
insert into rls_t select 16,'Stranger C sees nothing',(select count(*) from subjects)=0 and (select count(*) from topics)=0 and (select count(*) from assessments)=0 and (select count(*) from grants)=0 and (select count(*) from profiles where id <> auth.uid())=0 and jsonb_array_length(get_shared_with_me())=0;

-- ===== Signed-out visitor =====
reset role;
select set_config('request.jwt.claims','{"role":"anon"}',true);
set local role anon;
do $$ begin
  begin perform count(*) from subjects; insert into rls_t values (17,'Signed-out visitor cannot read tables',false);
  exception when others then insert into rls_t values (17,'Signed-out visitor cannot read tables',true); end;
  begin perform get_shared_with_me(); insert into rls_t values (18,'Signed-out visitor cannot call sharing function',false);
  exception when others then insert into rls_t values (18,'Signed-out visitor cannot call sharing function',true); end;
  begin perform accept_invite('testcode1'); insert into rls_t values (19,'Signed-out visitor cannot accept invites',false);
  exception when others then insert into rls_t values (19,'Signed-out visitor cannot accept invites',true); end;
end $$;

reset role;
select n, test, ok from public.rls_t order by n;
rollback;
