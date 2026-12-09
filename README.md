# StudyPath Classroom

A one-way communication and progress tool for teachers and families. Teachers post announcements ("blasts"), and parents see them on their main screen. There is no messaging of any kind.

## How it works
- **Teachers** create a class, add students (first name and last initial only), and share the class code with parents.
- **Parents** sign up, enter the class code and their child's name, and the teacher approves the request. A personal family code can link a parent instantly.
- **Parents** see announcements and updates about their child. They cannot reply or post anything.

## Status
Built so far: sign-up as teacher or parent, classes, roster, class and family codes, approving parents, announcements, the parent home screen with unread updates.

Next: teachers posting scores and notes (the database already supports them), then polish, email notifications and translated announcements.

## Project layout
- `classroom/`: the website (`index.html` and `app.js`, no build step). Netlify publishes this folder.
- `supabase/classroom_schema.sql`: the full database setup, including security rules.
- `netlify.toml`: tells Netlify to publish the `classroom` folder.

## Database
Project `studypath-classroom-ca` on Supabase, hosted in Canada (`ca-central-1`). Run `supabase/classroom_schema.sql` in the SQL editor to recreate it.

In Supabase, set Authentication > URL Configuration > Site URL to the live address so confirmation emails link back to the app.

## Keys
`SB_URL` and `SB_KEY` near the top of `classroom/app.js` are public by design. Never commit the service-role key, a database password, or a GitHub token.

## Privacy by design
Parents see only their own child. Teachers see only their own classes. Class codes can only be regenerated, not typed in. Only first name and last initial are stored for students.
