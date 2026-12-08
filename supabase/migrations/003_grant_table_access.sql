-- Already applied to the live project. Keep for new environments.
-- Run this right after schema.sql: without it, signed-in users get "permission denied" on every table.

-- Start clean: nobody gets table access by default
revoke all on all tables in schema public from anon, authenticated;

-- Signed-in users can use the tables; row-level security still decides which rows
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on
  public.subjects, public.topics, public.assessments,
  public.activity, public.grants, public.grant_subjects
to authenticated;
