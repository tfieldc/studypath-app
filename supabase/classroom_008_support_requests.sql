-- StudyPath Classroom: Support requests (simple tickets).
-- Teachers and parents send a message from the Support page. Each one gets a number
-- and a status (open, in progress, closed). People can only send and see their own.
-- You can read and update them in Supabase (Table Editor > support_requests) until a
-- ticketing tool or email forwarding is connected.

create table if not exists public.support_requests (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  role        text check (role in ('teacher','parent')),
  name        text check (char_length(name) <= 100),
  email       text check (char_length(email) <= 254),
  topic       text not null check (topic in ('help','problem','idea','account','other')),
  message     text not null check (char_length(message) between 1 and 4000),
  status      text not null default 'open' check (status in ('open','in_progress','closed')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists support_requests_user_idx on public.support_requests (user_id, created_at desc);

alter table public.support_requests enable row level security;

-- Send your own (status always starts as open)
create policy "send own support request" on public.support_requests for insert
  with check (user_id = auth.uid() and status = 'open');
-- See your own
create policy "read own support requests" on public.support_requests for select
  using (user_id = auth.uid());
-- No update or delete for app users: only you (the owner) change status, from Supabase.

-- Stop spam: at most 10 requests per person per day
create or replace function public.support_requests_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.support_requests
      where user_id = new.user_id and created_at > now() - interval '1 day') >= 10 then
    raise exception 'You''ve sent a lot of messages today. Please try again tomorrow.';
  end if;
  return new;
end $$;
drop trigger if exists support_requests_limit on public.support_requests;
create trigger support_requests_limit before insert on public.support_requests
  for each row execute function public.support_requests_limit();

-- Keep updated_at current when you change a status
create or replace function public.support_requests_touch() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists support_requests_touch on public.support_requests;
create trigger support_requests_touch before update on public.support_requests
  for each row execute function public.support_requests_touch();

grant select, insert on public.support_requests to authenticated;

-- The helpers only run when a request is saved or changed; nobody can call them directly.
revoke execute on function public.support_requests_limit() from public, anon, authenticated;
revoke execute on function public.support_requests_touch() from public, anon, authenticated;
