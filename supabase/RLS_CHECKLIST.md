# Row-level security (RLS) checklist

RLS means the database itself decides who can see or change each row. The app can have bugs and the data is still protected.

## Current setup
- RLS is ON for every table in `public`.
- Students own their rows (`owner_id = auth.uid()`).
- Parents and tutors get access only through an active grant, and only to the subjects the student picked.
- Notes are never shared. Parents and tutors read through `get_shared_with_me()`, which returns topic names, statuses and scores only.
- Signed-out visitors can read nothing.

## When you add a new table
1. Turn on RLS: `alter table public.new_table enable row level security;`
2. Add a policy for the owner (copy the pattern from `subjects` in `schema.sql`).
3. Give signed-in users only the permissions they need: `grant select, insert, update, delete on public.new_table to authenticated;` (never to `anon`).
4. If parents or tutors should see it, add it to `get_shared_with_me()` instead of giving them direct table access.
5. Add checks for it to `supabase/tests/rls_tests.sql` and run the file.
6. Run the Supabase security advisor and fix anything it flags.

## How to run the tests
Paste `supabase/tests/rls_tests.sql` into the Supabase SQL editor and run it. Every row in the result should say `ok = true`. The test creates fake users inside a transaction and rolls it back, so it leaves no data behind.

## Rules of thumb
- Never put the service-role key in the app or the repository. It bypasses RLS.
- A new feature that shows data to someone other than the owner needs a test before it ships.
