-- StudyPath Classroom: support tickets are for teachers to get help from the StudyPath team.
-- Parents can't open tickets (they see quick answers and are pointed to the school / teacher).
-- Adds the fields help desks expect, so tickets can later be sent to an email inbox or a
-- help desk (Microsoft, HubSpot, Freshdesk...). Ticket number in the app: SP- + id (SP-0007).
--   subject       short title of the ticket
--   priority      low / normal / urgent
--   forwarded_at  set when the ticket has been sent on to the help desk or inbox
--   external_ref  the help desk's own ticket number, once it has one
-- Applied to the live database on 2026-12-10 (the table was empty).

alter table public.support_requests
  add column subject text not null check (char_length(subject) between 1 and 120),
  add column priority text not null default 'normal' check (priority in ('low','normal','urgent')),
  add column external_ref text check (char_length(external_ref) <= 200),
  add column forwarded_at timestamptz;

alter table public.support_requests drop constraint if exists support_requests_role_check;
alter table public.support_requests add constraint support_requests_role_check check (role = 'teacher');

drop policy if exists "send own support request" on public.support_requests;
create policy "teachers send own tickets" on public.support_requests for insert
  with check (user_id = auth.uid() and public.is_teacher() and status = 'open'
              and external_ref is null and forwarded_at is null);

-- Quick lookup of tickets not yet sent on, for the future email / help desk sender
create index if not exists support_requests_unforwarded_idx on public.support_requests (created_at) where forwarded_at is null;

comment on table public.support_requests is 'Teacher support tickets for the StudyPath team. Ticket number shown in the app is SP- plus id padded to 4 digits. forwarded_at and external_ref are set when a ticket is sent to an email inbox or help desk.';
