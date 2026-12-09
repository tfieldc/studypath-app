-- StudyPath Classroom: teachers can edit calendar events (applied as class_events_edit_feed).
-- (Teachers already had permission to update events in 005. This adds a parent update when the date, time or title changes.)
create function public.on_event_change() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.title is distinct from old.title or new.starts_on is distinct from old.starts_on
     or new.ends_on is distinct from old.ends_on or new.start_time is distinct from old.start_time
     or new.end_time is distinct from old.end_time then
    insert into updates (class_id, kind, text)
    values (new.class_id, 'event', left('Event changed: ' || new.title || ', now on ' || trim(to_char(new.starts_on, 'Mon FMDD'))
      || case when new.start_time is not null then ' at ' || trim(to_char(new.start_time, 'FMHH12:MI AM')) else '' end, 200));
  end if;
  return new;
end $$;
revoke execute on function public.on_event_change() from public, anon, authenticated;
create trigger events_feed_change after update on public.class_events for each row execute function public.on_event_change();
