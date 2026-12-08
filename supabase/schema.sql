-- StudyPath backend schema (Supabase / Postgres)
-- Run in the Supabase SQL editor. Auth users live in auth.users; profiles mirror them.

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Student',
  weekly_goal int not null default 3 check (weekly_goal between 1 and 20),
  created_at timestamptz not null default now()
);

create table subjects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table topics (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references subjects(id) on delete cascade,
  name text not null,
  status smallint not null default 0 check (status in (0,1,2)), -- 0 not started, 1 learning, 2 mastered
  note text not null default '',
  note_private boolean not null default false,
  updated_at timestamptz not null default now()
);

create table assessments (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references subjects(id) on delete cascade,
  name text not null,
  score numeric not null check (score >= 0),
  max_score numeric not null check (max_score > 0),
  taken_at timestamptz not null default now()
);

create table activity (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  text text not null,
  counts_as_progress boolean not null default false,
  created_at timestamptz not null default now()
);

-- Sharing: one grant per invited person, scoped to chosen subjects.
create table grants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  grantee_id uuid references profiles(id) on delete cascade, -- null until the invite is accepted
  invite_label text not null,                                 -- name or email typed by the student
  invite_code text not null unique default encode(gen_random_bytes(16), 'hex'),
  role text not null check (role in ('parent','tutor')),
  permission text not null default 'view' check (permission in ('view','comment')),
  status text not null default 'pending' check (status in ('pending','active','revoked')),
  created_at timestamptz not null default now()
);

create table grant_subjects (
  grant_id uuid not null references grants(id) on delete cascade,
  subject_id uuid not null references subjects(id) on delete cascade,
  primary key (grant_id, subject_id)
);

create index on subjects (owner_id);
create index on topics (subject_id);
create index on assessments (subject_id);
create index on activity (owner_id, created_at desc);
create index on grants (grantee_id) where status = 'active';

-- Helper: can the current user view this subject through an active grant?
create function can_view_subject(sid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from grant_subjects gs
    join grants g on g.id = gs.grant_id
    where gs.subject_id = sid
      and g.grantee_id = auth.uid()
      and g.status = 'active'
  );
$$;

-- Row-level security
alter table profiles enable row level security;
alter table subjects enable row level security;
alter table topics enable row level security;
alter table assessments enable row level security;
alter table activity enable row level security;
alter table grants enable row level security;
alter table grant_subjects enable row level security;

create policy "own profile" on profiles for all using (id = auth.uid()) with check (id = auth.uid());

create policy "owner manages subjects" on subjects for all
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "grantee reads shared subjects" on subjects for select
  using (can_view_subject(id));

create policy "owner manages topics" on topics for all
  using (exists (select 1 from subjects s where s.id = subject_id and s.owner_id = auth.uid()))
  with check (exists (select 1 from subjects s where s.id = subject_id and s.owner_id = auth.uid()));
create policy "grantee reads shared topics" on topics for select
  using (can_view_subject(subject_id));

create policy "owner manages assessments" on assessments for all
  using (exists (select 1 from subjects s where s.id = subject_id and s.owner_id = auth.uid()))
  with check (exists (select 1 from subjects s where s.id = subject_id and s.owner_id = auth.uid()));
create policy "grantee reads shared assessments" on assessments for select
  using (can_view_subject(subject_id));

create policy "owner manages activity" on activity for all
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "owner manages grants" on grants for all
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "grantee sees own grant" on grants for select
  using (grantee_id = auth.uid());

create policy "owner manages grant subjects" on grant_subjects for all
  using (exists (select 1 from grants g where g.id = grant_id and g.owner_id = auth.uid()))
  with check (exists (select 1 from grants g where g.id = grant_id and g.owner_id = auth.uid()));

-- Accepting an invite: the grantee calls this with the code from the link.
create function accept_invite(code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update grants
     set grantee_id = auth.uid(), status = 'active'
   where invite_code = code and status = 'pending';
  if not found then raise exception 'Invite is invalid or already used'; end if;
end $$;

-- Create a profile row automatically when someone signs up.
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', 'Student'));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- NOTE: run migrations/001_harden_functions_and_private_notes.sql after this file.
