-- StudyPath Classroom: class calendar (applied to studypath-classroom-ca as class_calendar_events)
-- Teachers add and delete events for their own classes. Approved parents can only read them.

create table public.class_events (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  details text not null default '' check (char_length(details) <= 1000),
  starts_on date not null, ends_on date, start_time time, end_time time,
  created_at timestamptz not null default now(),
  check (ends_on is null or (ends_on >= starts_on and ends_on <= starts_on + 60)),
  check (end_time is null or start_time is not null),
  check (end_time is null or ends_on is not null and ends_on > starts_on or end_time > start_time)
);
create index on public.class_events (class_id, starts_on);
alter table public.class_events enable row level security;
create policy "teacher manages events" on public.class_events for all
  using (public.is_class_teacher(class_id)) with check (public.is_class_teacher(class_id));
create policy "parent reads events" on public.class_events for select using (public.parent_in_class(class_id));
revoke all on public.class_events from anon, authenticated;
grant select, delete on public.class_events to authenticated;
grant insert (class_id, title, details, starts_on, ends_on, start_time, end_time) on public.class_events to authenticated;
grant update (title, details, starts_on, ends_on, start_time, end_time) on public.class_events to authenticated;

-- New events show up in the parent updates feed
alter table public.updates drop constraint updates_kind_check;
alter table public.updates add constraint updates_kind_check check (kind in ('announcement','grade','note','progress','event'));
create function public.on_event() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into updates (class_id, kind, text)
  values (new.class_id, 'event', left('New event: ' || new.title || ' on ' || trim(to_char(new.starts_on, 'Mon FMDD')), 200));
  return new;
end $$;
revoke execute on function public.on_event() from public, anon, authenticated;
create trigger events_feed after insert on public.class_events for each row execute function public.on_event();
