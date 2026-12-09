-- StudyPath Classroom database (Supabase / Postgres, Canada region ca-central-1).
-- Already applied to project studypath-classroom-ca. Run this in the SQL editor to recreate it.

-- ===== Tables =====
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'User' check (char_length(display_name) between 1 and 80),
  role text not null check (role in ('teacher','parent')),
  updates_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  teacher_name text not null default '',
  name text not null check (char_length(name) between 1 and 80),
  grade text not null default '' check (char_length(grade) <= 20),
  school_year text not null default '' check (char_length(school_year) <= 20),
  class_code text not null unique,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  first_name text not null check (char_length(first_name) between 1 and 40),
  last_initial text not null check (char_length(last_initial) between 1 and 2),
  family_code text not null unique,
  created_at timestamptz not null default now()
);

create table public.guardian_links (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  parent_id uuid not null references public.profiles(id) on delete cascade,
  parent_name text not null default '',
  created_at timestamptz not null default now(),
  unique (student_id, parent_id)
);

create table public.join_requests (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  parent_id uuid not null references public.profiles(id) on delete cascade,
  parent_name text not null default '',
  child_first text not null check (char_length(child_first) between 1 and 40),
  child_initial text not null check (char_length(child_initial) between 1 and 2),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  student_id uuid references public.students(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 4000),
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  score numeric not null check (score >= 0),
  max_score numeric not null check (max_score > 0),
  taken_on date not null default current_date,
  created_at timestamptz not null default now()
);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  visibility text not null default 'private' check (visibility in ('private','shared')),
  created_at timestamptz not null default now()
);

create table public.updates (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid references public.students(id) on delete cascade,
  kind text not null check (kind in ('announcement','grade','note')),
  text text not null,
  created_at timestamptz not null default now()
);

create index on public.classes (teacher_id);
create index on public.students (class_id);
create index on public.guardian_links (parent_id);
create index on public.guardian_links (student_id);
create index on public.join_requests (class_id);
create index on public.join_requests (parent_id);
create index on public.announcements (class_id, created_at desc);
create index on public.assessments (student_id);
create index on public.notes (student_id);
create index on public.updates (class_id, created_at desc);
create index on public.updates (student_id);

-- ===== Helpers (security definer so policies never recurse) =====
create function public.gen_code(n int) returns text
language plpgsql volatile set search_path = public, extensions as $$
declare chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; s text := ''; i int;
begin
  for i in 1..n loop
    s := s || substr(chars, 1 + (get_byte(gen_random_bytes(1), 0) % 32), 1);
  end loop;
  return s;
end $$;

create function public.is_teacher() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'teacher');
$$;
create function public.is_class_teacher(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from classes where id = cid and teacher_id = auth.uid());
$$;
create function public.is_student_teacher(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from students s join classes c on c.id = s.class_id where s.id = sid and c.teacher_id = auth.uid());
$$;
create function public.parent_of_student(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from guardian_links where student_id = sid and parent_id = auth.uid());
$$;
create function public.parent_in_class(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from guardian_links gl join students s on s.id = gl.student_id where s.class_id = cid and gl.parent_id = auth.uid());
$$;

-- ===== Trigger functions =====
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name, role)
  values (new.id,
          left(coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), 'User'), 80),
          case when new.raw_user_meta_data->>'role' = 'teacher' then 'teacher' else 'parent' end);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.set_class_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.teacher_id := auth.uid();
  new.teacher_name := coalesce((select display_name from profiles where id = auth.uid()), '');
  loop
    new.class_code := gen_code(6);
    exit when not exists (select 1 from classes where class_code = new.class_code);
  end loop;
  return new;
end $$;
create trigger classes_before_insert before insert on public.classes
  for each row execute function public.set_class_fields();

create function public.set_student_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  loop
    new.family_code := gen_code(8);
    exit when not exists (select 1 from students where family_code = new.family_code);
  end loop;
  return new;
end $$;
create trigger students_before_insert before insert on public.students
  for each row execute function public.set_student_fields();

create function public.set_author() returns trigger
language plpgsql security definer set search_path = public as $$
begin new.author_id := auth.uid(); return new; end $$;
create trigger announcements_author before insert on public.announcements for each row execute function public.set_author();
create trigger notes_author before insert on public.notes for each row execute function public.set_author();

create function public.on_announcement() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into updates (class_id, kind, text) values (new.class_id, 'announcement', left(new.title, 200));
  return new;
end $$;
create trigger announcements_feed after insert on public.announcements for each row execute function public.on_announcement();

create function public.on_assessment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into updates (class_id, student_id, kind, text)
  select s.class_id, s.id, 'grade', left('New score posted: ' || new.title, 200) from students s where s.id = new.student_id;
  return new;
end $$;
create trigger assessments_feed after insert on public.assessments for each row execute function public.on_assessment();

create function public.on_note() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.visibility = 'shared' then
    insert into updates (class_id, student_id, kind, text)
    select s.class_id, s.id, 'note', 'Your teacher shared a note' from students s where s.id = new.student_id;
  end if;
  return new;
end $$;
create trigger notes_feed after insert on public.notes for each row execute function public.on_note();

-- ===== Joining and codes (the only way links get created) =====
create function public.request_join(p_code text, p_first text, p_initial text) returns uuid
language plpgsql security definer set search_path = public as $$
declare c classes; rid uuid; pname text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select display_name into pname from profiles where id = auth.uid() and role = 'parent';
  if not found then raise exception 'Only parent accounts can join a class'; end if;
  if char_length(trim(coalesce(p_first, ''))) = 0 or char_length(trim(coalesce(p_initial, ''))) = 0 then
    raise exception 'Enter your child''s first name and last initial';
  end if;
  select * into c from classes where class_code = upper(trim(p_code)) and not archived;
  if not found then raise exception 'That class code was not found'; end if;
  if (select count(*) from join_requests where parent_id = auth.uid() and status = 'pending') >= 10 then
    raise exception 'You have too many pending requests';
  end if;
  insert into join_requests (class_id, parent_id, parent_name, child_first, child_initial)
  values (c.id, auth.uid(), pname, left(trim(p_first), 40), left(trim(p_initial), 2))
  returning id into rid;
  return rid;
end $$;

create function public.claim_family_code(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare s students; pname text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select display_name into pname from profiles where id = auth.uid() and role = 'parent';
  if not found then raise exception 'Only parent accounts can use a family code'; end if;
  select * into s from students where family_code = upper(trim(p_code));
  if not found then raise exception 'That family code was not found'; end if;
  insert into guardian_links (student_id, parent_id, parent_name) values (s.id, auth.uid(), pname)
  on conflict (student_id, parent_id) do nothing;
  return s.id;
end $$;

create function public.approve_join(p_request uuid, p_student uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r join_requests;
begin
  select * into r from join_requests where id = p_request and status = 'pending';
  if not found or not is_class_teacher(r.class_id) then raise exception 'Request not found'; end if;
  if not exists (select 1 from students where id = p_student and class_id = r.class_id) then
    raise exception 'Pick a student from this class';
  end if;
  insert into guardian_links (student_id, parent_id, parent_name) values (p_student, r.parent_id, r.parent_name)
  on conflict (student_id, parent_id) do nothing;
  update join_requests set status = 'approved', student_id = p_student where id = p_request;
end $$;

create function public.reject_join(p_request uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r join_requests;
begin
  select * into r from join_requests where id = p_request and status = 'pending';
  if not found or not is_class_teacher(r.class_id) then raise exception 'Request not found'; end if;
  update join_requests set status = 'rejected' where id = p_request;
end $$;

create function public.new_class_code(p_class uuid) returns text
language plpgsql security definer set search_path = public as $$
declare code text;
begin
  if not is_class_teacher(p_class) then raise exception 'Class not found'; end if;
  loop
    code := gen_code(6);
    exit when not exists (select 1 from classes where class_code = code);
  end loop;
  update classes set class_code = code where id = p_class;
  return code;
end $$;

create function public.new_family_code(p_student uuid) returns text
language plpgsql security definer set search_path = public as $$
declare code text;
begin
  if not is_student_teacher(p_student) then raise exception 'Student not found'; end if;
  loop
    code := gen_code(8);
    exit when not exists (select 1 from students where family_code = code);
  end loop;
  update students set family_code = code where id = p_student;
  return code;
end $$;

-- ===== Row-level security =====
alter table public.profiles enable row level security;
alter table public.classes enable row level security;
alter table public.students enable row level security;
alter table public.guardian_links enable row level security;
alter table public.join_requests enable row level security;
alter table public.announcements enable row level security;
alter table public.assessments enable row level security;
alter table public.notes enable row level security;
alter table public.updates enable row level security;

create policy "own profile read" on public.profiles for select using (id = auth.uid());
create policy "own profile update" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy "teacher manages classes" on public.classes for all
  using (teacher_id = auth.uid()) with check (teacher_id = auth.uid() and public.is_teacher());
create policy "parent reads class" on public.classes for select using (public.parent_in_class(id));

create policy "teacher manages students" on public.students for all
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
create policy "parent reads child" on public.students for select using (public.parent_of_student(id));

create policy "teacher reads links" on public.guardian_links for select using (public.is_student_teacher(student_id));
create policy "teacher removes links" on public.guardian_links for delete using (public.is_student_teacher(student_id));
create policy "parent reads own links" on public.guardian_links for select using (parent_id = auth.uid());
create policy "parent leaves" on public.guardian_links for delete using (parent_id = auth.uid());

create policy "parent reads own requests" on public.join_requests for select using (parent_id = auth.uid());
create policy "teacher reads class requests" on public.join_requests for select using (public.is_class_teacher(class_id));

create policy "teacher manages announcements" on public.announcements for all
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
create policy "parent reads announcements" on public.announcements for select using (public.parent_in_class(class_id));

create policy "teacher manages assessments" on public.assessments for all
  using (public.is_student_teacher(student_id)) with check (public.is_student_teacher(student_id));
create policy "parent reads assessments" on public.assessments for select using (public.parent_of_student(student_id));

create policy "teacher manages notes" on public.notes for all
  using (public.is_student_teacher(student_id)) with check (public.is_student_teacher(student_id));
create policy "parent reads shared notes" on public.notes for select
  using (visibility = 'shared' and public.parent_of_student(student_id));

create policy "teacher reads updates" on public.updates for select using (public.is_class_teacher(class_id));
create policy "parent reads updates" on public.updates for select
  using ((student_id is null and public.parent_in_class(class_id)) or (student_id is not null and public.parent_of_student(student_id)));

-- ===== Permissions: nothing by default, then only what each screen needs =====
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

grant select on public.profiles to authenticated;
grant update (display_name, updates_seen_at) on public.profiles to authenticated;

grant select, delete on public.classes to authenticated;
grant insert (name, grade, school_year) on public.classes to authenticated;
grant update (name, grade, school_year, archived) on public.classes to authenticated;

grant select, delete on public.students to authenticated;
grant insert (class_id, first_name, last_initial) on public.students to authenticated;
grant update (first_name, last_initial) on public.students to authenticated;

grant select, delete on public.guardian_links to authenticated;
grant select on public.join_requests to authenticated;

grant select, delete on public.announcements to authenticated;
grant insert (class_id, title, body, pinned) on public.announcements to authenticated;
grant update (title, body, pinned) on public.announcements to authenticated;

grant select, delete on public.assessments to authenticated;
grant insert (student_id, title, score, max_score, taken_on) on public.assessments to authenticated;
grant update (title, score, max_score, taken_on) on public.assessments to authenticated;

grant select, delete on public.notes to authenticated;
grant insert (student_id, body, visibility) on public.notes to authenticated;
grant update (body, visibility) on public.notes to authenticated;

grant select on public.updates to authenticated;

-- Functions that policies and the app call (signed-in users only)
grant execute on function
  public.is_teacher(), public.is_class_teacher(uuid), public.is_student_teacher(uuid),
  public.parent_of_student(uuid), public.parent_in_class(uuid),
  public.request_join(text, text, text), public.claim_family_code(text),
  public.approve_join(uuid, uuid), public.reject_join(uuid),
  public.new_class_code(uuid), public.new_family_code(uuid)
to authenticated;
