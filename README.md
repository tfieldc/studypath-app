# StudyPath

A student progress tracker. A static web app (no build step) that talks to a Supabase database.

## What works
- Sign up and sign in, subjects, topics with status, personal notes, scores, dashboard, weekly goal, activity feed.
- Sharing: invite a parent or tutor by link. They see topics, status and scores for the subjects the student picks, never the notes.
- Insights: topic mastery, weekly progress chart, score history per subject, areas needing attention.
- Grades: weighted grade calculator with a target-grade planner. Saved on the device only.

## Files
- `index.html`: page shell and styles.
- `app.js`: sign-in, data loading, subjects, sharing.
- `features.js`: Insights and the grade calculator. It is loaded before `app.js`.

## Deploy on Netlify
Link this repository in Netlify. Leave the build command empty and publish from the top folder. Every push to `main` then goes live automatically.

In Supabase, set Authentication > URL Configuration > Site URL to your Netlify address.

## Database
The `supabase/` folder holds the database setup. Run in this order:
1. `schema.sql`
2. `migrations/001_harden_functions_and_private_notes.sql`
3. `migrations/002_sharing_no_notes.sql`
4. `migrations/003_grant_table_access.sql`

Then paste `tests/rls_tests.sql` into the SQL editor to check the security rules. See `RLS_CHECKLIST.md` before adding tables.

## Keys
`SUPABASE_URL` and `SUPABASE_KEY` near the top of `app.js` are public by design. Never commit the service-role key, a database password, or a GitHub token.
