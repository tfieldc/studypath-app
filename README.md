# StudyPath Classroom

A one-way communication and progress tool for teachers and families. Teachers post announcements ("blasts") and progress; parents see them. There is no messaging of any kind.

Live site: https://studypath-app.tristancaulfield8.workers.dev (hosted on Cloudflare, updates automatically from this repository).

## What it does
- **Teachers** create a class, add students (first name and last initial only), and share the class code. They approve each parent who asks to join.
- **Subjects and topics**: mark each topic as Not started, Learning or Mastered for each student.
- **Scores and weighted grades**: types of work (e.g. Tests 50%) per subject; the app works out the grade so far.
- **Notes**: private (teacher only) or shared with parents.
- **Weekly goals**: e.g. "master 2 topics this week", with an optional focus. Counted Monday to Sunday.
- **Parents** see announcements, updates, progress, grades, shared notes and goals. View only. Announcements are the first thing they see after signing in, with a "Show" filter per child.
- **Menu**: teachers and parents both get a menu of icons on the left that opens with the ☰ button (on a phone it slides in from the left).
- **Support**: teachers and parents both get quick answers. Teachers can also open support tickets for the StudyPath team (numbered SP-0001 and up, with a subject, topic, urgency and status: open, in progress or closed). They're saved in the `support_requests` table: read and update them in Supabase under Table Editor > support_requests. `forwarded_at` and `external_ref` are ready for sending tickets on to an email inbox or a help desk later. Parents can't open tickets: they're pointed to the school, or to the teacher for app problems.
- **Add to Home Screen**: on a phone, the site can be added to the home screen and opens like an app with the StudyPath icon. The browser tab shows the number of new posts.
- **Translated announcements**: parents pick a language in Settings; announcements are translated by Cloudflare's AI (free allowance, no data kept by the model).
- **Email alerts** (opt-in): a short summary when something new is posted. Needs an email service before it sends (see below).

## Project layout
- `classroom/`: the website (`index.html`, `app.js`). No build step.
- `worker/index.js`: small Cloudflare server that serves the website and answers `/api/translate`.
- `wrangler.jsonc`: Cloudflare settings.
- `supabase/`: database setup, in order: `classroom_schema.sql`, `classroom_002_subjects_progress.sql`, `classroom_003_weighted_grades.sql`, `classroom_004_goals_language_email_alerts.sql`.
- `supabase/functions/send-alerts/`: the email sender (already deployed to Supabase).

## Turning on email alerts
Everything is in place except the email service:
1. Buy a domain (about $15 a year) and create a free account at resend.com. Verify the domain there.
2. In Supabase, open Edge Functions, then Secrets, and add `RESEND_API_KEY` (from Resend) and `ALERT_FROM` (for example `StudyPath <alerts@yourdomain.ca>`).
3. That's it. Every 15 minutes the sender emails any queued updates. Until then it does nothing.

## Database
Project `studypath-classroom-ca` on Supabase, hosted in Canada (`ca-central-1`). Row-level security is on for every table.

## Keys
The Supabase URL and publishable key in `classroom/app.js` and `wrangler.jsonc` are public by design. Never commit the service-role key, a database password, a Resend key, or a GitHub token.
