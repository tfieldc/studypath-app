-- StudyPath Classroom, step 4: weekly goals, parent language and email settings, email outbox.
-- Already applied to project studypath-classroom-ca. Run after classroom_003_weighted_grades.sql to recreate.

-- Weekly goals (set by the teacher, per student)
alter table public.students add column weekly_goal smallint check (weekly_goal between 1 and 20);
alter table public.students add column goal_focus text not null default '' check (char_length(goal_focus) <= 140);
grant update (weekly_goal, goal_focus) on public.students to authenticated;

-- Parent settings: announcement language and email alerts
alter table public.profiles add column language text not null default 'en' check (language ~ '^[a-z]{2,3}$');
alter table public.profiles add column email_alerts boolean not null default false;
grant update (language, email_alerts) on public.profiles to authenticated;

-- Email outbox: filled automatically, read only by the server-side sender
create table public.email_outbox (
  id bigint generated always as identity primary key,
  parent_id uuid not null references public.profiles(id) on delete cascade,
  update_id uuid not null references public.updates(id) on delete cascade,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  attempts smallint not null default 0,
  last_error text,
  unique (parent_id, update_id)
);
create index on public.email_outbox (created_at) where sent_at is null;
alter table public.email_outbox enable row level security;
revoke all on public.email_outbox from anon, authenticated;

create function public.queue_update_emails() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into email_outbox (parent_id, update_id)
  select distinct gl.parent_id, new.id
    from guardian_links gl
    join students s on s.id = gl.student_id
    join profiles p on p.id = gl.parent_id
   where p.email_alerts
     and ((new.student_id is null and s.class_id = new.class_id) or gl.student_id = new.student_id)
  on conflict do nothing;
  return new;
end $$;
revoke execute on function public.queue_update_emails() from public, anon, authenticated;
create trigger updates_queue_emails after insert on public.updates
  for each row execute function public.queue_update_emails();

-- Every 15 minutes, ask the send-alerts function to email anything queued.
-- The key in the header is the public (anon) key, which is safe to share.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select cron.schedule(
  'send-parent-email-alerts',
  '*/15 * * * *',
  $cron$
  select net.http_post(
    url := 'https://cfmievuuhtrxuythtnzu.supabase.co/functions/v1/send-alerts',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNmbWlldnV1aHRyeHV5dGh0bnp1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3MzU5NzUsImV4cCI6MjExMjMxMTk3NX0.dKswWDg0jJ0fRCpluEGE11AW7Ix1CFucJQNEDj6ybM0'
    ),
    body := '{}'::jsonb
  );
  $cron$
);
