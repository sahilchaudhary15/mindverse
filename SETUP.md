# MINDVERSE: setup (Supabase), Phases 2 and 3

## 1. Create the Supabase project
1. Go to https://supabase.com, create a project, and wait for it to finish provisioning.
2. **Project Settings, API:** copy the *Project URL* and the *anon public* key. Never copy the `service_role` key into this app.

## 2. Run the SQL migrations (in order)
Open **SQL Editor, New query**, paste each file in full, and click **Run**. Run them in this order and wait for "Success" each time:

1. `supabase/migrations/001_schema.sql` (tables, constraints, indexes)
2. `supabase/migrations/002_rls.sql` (Row Level Security and policies)
3. `supabase/migrations/003_storage_functions.sql` (signup trigger, server functions, notifications, storage buckets and policies, seed data)
4. `supabase/migrations/004_phase3.sql` (Phase 3: What If, Mystery, Brain Arena, Discovery, polls, bookmarks, XP events, achievements, missions, rate limits and all secure XP/quiz/mystery functions)
5. `supabase/migrations/005_seed_content.sql` (starter content: 7 What If scenarios, 7 mysteries, 7 quizzes, 12 discoveries; **optional**, skip it if you want to write your own content)

Each file is meant to run once on a fresh project. If you already ran 001 to 003 earlier, just run 004 then 005 (004 is written to upgrade an existing Phase 2 database). To start over, use **Database, Backups** or create a new project.

## 3. Auth settings (Authentication)
- **Providers, Email:** enabled. Keep **Confirm email** ON (email verification).
- **Sign In / Providers, Password:** set minimum password length to **8** (the app enforces 8 too).
- **URL Configuration:**
  - Site URL: `http://localhost:5173` while developing, your Vercel URL in production.
  - Redirect URLs: add `http://localhost:5173/**` and `https://YOUR-APP.vercel.app/**`.
- The built-in email service is rate limited. For real use, configure custom SMTP under **Authentication, SMTP**.

## 4. Environment variables
Copy `.env.example` to `.env` and fill in:

```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

On Vercel, add the same two variables under **Project Settings, Environment Variables**. `vercel.json` already rewrites all routes to `index.html`.

## 5. Run
```
npm install
npm run dev
```

## 6. Make your first admin
Admin rights cannot be granted from the app (a database trigger blocks it). After signing up, run this once in the SQL Editor:

```sql
update public.profiles set role = 'admin' where username = 'YOUR_USERNAME';
```

Use `'moderator'` for a moderator.

## 7. Verify the database rules (optional but recommended)
`supabase/tests/` contains a test suite: 240 checks on RLS, permissions, XP, quiz and mystery functions and storage policies, plus 43 checks that the starter content is complete and playable. It runs against a **scratch** local Postgres (not Supabase):

```
createdb mv_scratch
supabase/tests/run.sh "postgresql://postgres@localhost:5432/mv_scratch"
```

It should end with `240 passed, 0 failed` and `43 passed, 0 failed`.

## 8. Manual checks to run in the browser
These need a real Supabase project and could not be run automatically:

- Sign up, then confirm the verification email arrives and its link works.
- Sign in, refresh the page (session should persist), sign out.
- Forgot password: request a link, open it, set a new password.
- Edit profile: change username (a taken name should be rejected), bio, upload a JPG under 2 MB (accepted) and a PDF or 5 MB image (rejected).
- Create a post with an image, see it on your profile, delete it.
- Follow and unfollow from a second account; check the counts and the follower lists.
- While signed out, open `/create`, `/profile` and `/admin`: each should redirect to sign in.

## 9. Phase 3 manual checks (need a real Supabase project and a browser)
The Phase 3 screens could not be run in the build environment (no network or npm), so please walk through these once:

**What If Universe**
- Open `/what-if`, filter by category, search, open a scenario and each exploration path, follow a decision, use *Back*.
- Open the Multiverse Map: select a node, jump to a connected scenario, press *Return*, press *Overview*.
- Submit a question from *Create, What If question*; see it under *My questions* as Pending; edit and delete it while Pending.
- Add a theory (hypothesis and fiction), like it, reply to it, delete it. Confirm it is labelled as unverified.

**Mystery Zone / Brain Arena**
- Open a mystery, reveal a hint, submit a wrong then a right answer, check the XP on your profile, reload and confirm the page shows it as solved.
- Play a quiz to the end, check the review and explanations, play it again (no XP unless your score improves). Play *Lightning Science* and let the timer run out (no XP, flagged as timed out).

**Discovery / Create / Home**
- Search and filter Discovery, save an item, find it on `/saved`, use Share (native sheet on phones, link copied on desktop).
- Create a text post, an image post, a poll (vote, change your vote), edit a post, delete a post; use *Preview* before publishing.
- On Home, claim a completed daily mission once (a second claim must give no XP).

**Admin** (after step 6)
- `/admin`, Questions: mark under review, approve, reject with a note, then *Publish as Official* using a published scenario; the author gets a notification and 100 XP once.
- Scenarios: create a draft, publish, feature, unpublish. Mysteries: publish a user submission.

## 10. Daily quiz
Quizzes of kind `daily` rotate automatically: the app shows one per UTC day (day number modulo the number of daily quizzes). Add more daily quizzes in the database to lengthen the rotation.

## 11. Phase 4: social, messaging, communities and administration

**Run these migrations after 001-005, in order** (SQL Editor, paste each file and Run):
`006_social_core.sql`, `007_messaging.sql`, `008_governance.sql`, `009_communities.sql`, `010_search_admin.sql`.
Re-running a file on a database that already has it will fail on "already exists"; they are meant to run once.

**Realtime.** 007 adds `messages` and `notifications` to the `supabase_realtime` publication. Confirm it under
Database, Publications, supabase_realtime (both tables ticked for Insert/Update). Realtime obeys Row Level Security,
so people only receive their own conversations and notifications. If it is off, everything still works; you just
need to refresh to see new items.

**Storage.** 007 creates a **private** bucket `message-images` (5 MB, JPEG/PNG/WebP/GIF). Check Storage, and confirm it
is NOT marked public. Images are shown through short-lived signed links. `community-images` (cover and profile
pictures) already exists from Phase 2.

**Administrators.** Only the database decides who is an admin (`profiles.role`). Make the first one in the SQL Editor
(section 6). After that, administrators can promote others in `/admin`, Users. Moderators have database-level
rights to review reports and remove content; the `/admin` pages are shown to administrators only.

**Manual checks (browser, two accounts A and B):**
1. A follows B; B sees a follower and a notification (live). B makes the account private; A unfollows, follows again and gets "Requested"; B accepts under Notifications, Follow requests.
2. A opens B's profile, Message. Send text and an image from each side. Unread badges update live; "Seen" appears after the other person opens it. Delete the conversation on one side only; the other side keeps its history.
3. B blocks A: A cannot message, follow, comment or see B's posts. Unblock under Privacy & safety.
4. Settings: message policy "Nobody" refuses new conversations; interaction policy "Only my followers" refuses comments from strangers.
5. A creates a public community, B joins, B posts a poll and a theory. A makes B a moderator; B removes a post with a reason. Create a private community and approve a join request.
6. Type `@username` in a comment: that user gets a mention notification. Reply to a comment; the author gets a reply notification. React to a post.
7. Search for a username, a community, a post, a What If and a discovery. Private communities and private accounts' posts must not appear for outsiders.
8. As admin: Overview numbers, suspend and restore a user (reason required), resolve a report, remove and restore a post, publish an announcement (it appears on every Notifications page), then open Audit log.
