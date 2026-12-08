# StudyPath

A student progress tracker. One static page (`index.html`, no build step) that talks to a Supabase database.

## What works
Sign up and sign in, subjects, topics with status, notes (with a private flag), scores, dashboard, weekly goal, activity feed.

## Not built yet
Invites and sharing (parent and tutor views), analytics charts, weighted grade calculator.

## Deploy on Netlify
Link this repository in Netlify. Leave the build command empty and publish from the top folder. Every push to `main` then goes live automatically.

In Supabase, set Authentication > URL Configuration > Site URL to your Netlify address.

## Database
The `supabase/` folder holds the database setup:
- `schema.sql`: tables and row-level security rules (run first).
- `migrations/001_harden_functions_and_private_notes.sql`: security fixes (already applied to the live project).

## Keys
`SUPABASE_URL` and `SUPABASE_KEY` near the top of `index.html` are public by design. Never commit the service-role key, a database password, or a GitHub token.
