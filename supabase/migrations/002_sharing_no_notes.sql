-- Already applied to the live project. Keep for new environments.
-- Sharing: invites expire, notes are never shared, one safe function returns shared progress.

create or replace function public.accept_invite(code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  update grants
     set grantee_id = auth.uid(), status = 'active'
   where invite_code = code
     and status = 'pending'
     and owner_id <> auth.uid()
     and created_at > now() - interval '14 days';
  if not found then raise exception 'This invite is invalid, expired, or already used'; end if;
end $$;

drop function if exists public.get_shared_topics(uuid);

create or replace function public.get_shared_with_me() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'grant_id', g.id,
    'role', g.role,
    'owner_name', p.display_name,
    'subjects', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id,
        'name', s.name,
        'topics', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'status', t.status, 'updated_at', t.updated_at) order by t.name), '[]'::jsonb)
                   from topics t where t.subject_id = s.id),
        'assessments', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'score', a.score, 'max_score', a.max_score, 'taken_at', a.taken_at) order by a.taken_at desc), '[]'::jsonb)
                        from assessments a where a.subject_id = s.id)
      ) order by s.name), '[]'::jsonb)
      from grant_subjects gs join subjects s on s.id = gs.subject_id
      where gs.grant_id = g.id
    )
  ) order by g.created_at desc), '[]'::jsonb)
  from grants g join profiles p on p.id = g.owner_id
  where g.grantee_id = auth.uid() and g.status = 'active';
$$;
revoke execute on function public.get_shared_with_me() from public, anon;
grant execute on function public.get_shared_with_me() to authenticated;
