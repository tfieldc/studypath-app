-- StudyPath Classroom, step 2: subjects, topics and per-student progress.
-- Already applied to project studypath-classroom-ca. Run after classroom_schema.sql to recreate.

create table public.class_subjects (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now()
);
create table public.class_topics (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.class_subjects(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now()
);
create table public.topic_progress (
  student_id uuid not null references public.students(id) on delete cascade,
  topic_id uuid not null references public.class_topics(id) on delete cascade,
  status smallint not null default 0 check (status in (0,1,2)),
  updated_at timestamptz not null default now(),
  primary key (student_id, topic_id)
);
alter table public.assessments add column subject_id uuid references public.class_subjects(id) on delete set null;

create index on public.class_subjects (class_id);
create index on public.class_topics (subject_id);
create index on public.topic_progress (topic_id);
create index on public.assessments (subject_id);

alter table public.updates drop constraint updates_kind_check;
alter table public.updates add constraint updates_kind_check check (kind in ('announcement','grade','note','progress'));

create function public.subject_class(sid uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select class_id from class_subjects where id = sid;
$$;

create function public.check_assessment_subject() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.subject_id is not null and not exists (
    select 1 from class_subjects cs join students s on s.class_id = cs.class_id
    where cs.id = new.subject_id and s.id = new.student_id) then
    raise exception 'That subject is not part of this student''s class';
  end if;
  return new;
end $$;
create trigger assessments_subject_check before insert or update on public.assessments
  for each row execute function public.check_assessment_subject();

create function public.set_topic_status(p_student uuid, p_topic uuid, p_status int) returns void
language plpgsql security definer set search_path = public as $$
declare old_status int; tname text; cid uuid;
begin
  if p_status not in (0,1,2) then raise exception 'Invalid status'; end if;
  if not is_student_teacher(p_student) then raise exception 'Student not found'; end if;
  select t.name, cs.class_id into tname, cid
    from class_topics t join class_subjects cs on cs.id = t.subject_id
    join students s on s.class_id = cs.class_id
   where t.id = p_topic and s.id = p_student;
  if not found then raise exception 'That topic is not part of this student''s class'; end if;
  select status into old_status from topic_progress where student_id = p_student and topic_id = p_topic;
  insert into topic_progress (student_id, topic_id, status, updated_at) values (p_student, p_topic, p_status, now())
  on conflict (student_id, topic_id) do update set status = excluded.status, updated_at = now();
  if p_status = 2 and coalesce(old_status, -1) <> 2 then
    insert into updates (class_id, student_id, kind, text) values (cid, p_student, 'progress', left('Mastered: ' || tname, 200));
  end if;
end $$;

alter table public.class_subjects enable row level security;
alter table public.class_topics enable row level security;
alter table public.topic_progress enable row level security;

create policy "teacher manages subjects" on public.class_subjects for all
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
create policy "parent reads subjects" on public.class_subjects for select using (public.parent_in_class(class_id));

create policy "teacher manages topics" on public.class_topics for all
  using (public.is_class_teacher(public.subject_class(subject_id))) with check (public.is_class_teacher(public.subject_class(subject_id)));
create policy "parent reads topics" on public.class_topics for select using (public.parent_in_class(public.subject_class(subject_id)));

create policy "teacher reads progress" on public.topic_progress for select using (public.is_student_teacher(student_id));
create policy "parent reads progress" on public.topic_progress for select using (public.parent_of_student(student_id));

revoke all on public.class_subjects, public.class_topics, public.topic_progress from anon, authenticated;
revoke execute on function public.subject_class(uuid), public.check_assessment_subject(), public.set_topic_status(uuid, uuid, int) from public, anon, authenticated;

grant select, delete on public.class_subjects to authenticated;
grant insert (class_id, name) on public.class_subjects to authenticated;
grant update (name) on public.class_subjects to authenticated;

grant select, delete on public.class_topics to authenticated;
grant insert (subject_id, name) on public.class_topics to authenticated;
grant update (name) on public.class_topics to authenticated;

grant select on public.topic_progress to authenticated;

grant insert (subject_id) on public.assessments to authenticated;
grant update (subject_id) on public.assessments to authenticated;

grant execute on function public.subject_class(uuid), public.set_topic_status(uuid, uuid, int) to authenticated;
