-- Already applied to the live project. Keep for new environments.

-- 1. Lock down function execution
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.accept_invite(text) from public, anon;
grant execute on function public.accept_invite(text) to authenticated;
revoke execute on function public.can_view_subject(uuid) from public, anon;
grant execute on function public.can_view_subject(uuid) to authenticated;

-- 2. Grantees may no longer read the raw topics table (it holds private notes)
drop policy if exists "grantee reads shared topics" on public.topics;
drop view if exists public.shared_topics;

-- 3. Grantees read topics only through this function, which blanks private notes
create or replace function public.get_shared_topics(p_subject uuid)
returns table (id uuid, subject_id uuid, name text, status smallint, updated_at timestamptz, note text)
language sql stable security definer set search_path = public as $$
  select t.id, t.subject_id, t.name, t.status, t.updated_at,
         case when t.note_private then '' else t.note end
  from public.topics t
  where t.subject_id = p_subject
    and public.can_view_subject(p_subject);
$$;
revoke execute on function public.get_shared_topics(uuid) from public, anon;
grant execute on function public.get_shared_topics(uuid) to authenticated;
