MMD ASSETS - GITHUB PAGES + SUPABASE (FULL VERSION)
============================================

The app is a normal website hosted free on GitHub Pages. Supabase stores the
data and handles the logins. There is no server for you to run.

Files in this folder
  schema.sql      the database setup (paste into Supabase once)
  supabase/functions/admin-users/index.ts
                  small program inside Supabase that lets admins create
                  accounts and reset passwords from the app (Part 3)
  site/           the website files you upload to GitHub
    index.html
    supabase-shim.js
    config.js     <- you edit this one (two values)
    .nojekyll

Menu names in Supabase and GitHub change from time to time. If a name below
does not match exactly, look for the closest one.


PART 1 - SUPABASE (the database and logins)
1. Go to supabase.com, sign up, and create a New project. Choose a region close
   to your users and save the database password somewhere safe.
2. Open  SQL Editor > New query. Paste the whole of schema.sql and press Run.
   It should say "Success". If it shows an error, copy the message and send it
   to me.
3. Open  Authentication  and check these two settings:
     - Email provider: turn OFF "Confirm email".
     - Sign-ups: turn OFF "Allow new users to sign up".
   (This keeps strangers from creating accounts.)
4. Create YOUR account first:
     Authentication > Users > Add user > Create new user
       Email:    yourname@mmd.local      (any username before the @)
       Password: choose a strong password
       Tick "Auto Confirm User", then Create.
   The very first account becomes the Admin automatically.
5. Open  Project Settings > API  (or "Data API"). Copy two values:
     - Project URL            (looks like https://abcdxyz.supabase.co)
     - the "anon" "public" key
   NEVER copy the "service_role" key anywhere. It must stay secret.


PART 2 - GITHUB (the website)
1. Open site/config.js in Notepad and paste your Project URL and anon key
   between the quotes. Save it.
2. On github.com, create a New repository (for example  mmd-assets).
   It must be Public for free GitHub Pages. That is fine: the files contain no
   secrets (the anon key is meant to be public), and all data is protected by the
   database rules and logins.
3. Click "uploading an existing file", drag in everything inside the site
   folder (index.html, supabase-shim.js, config.js, and .nojekyll if it shows),
   and Commit.
4. Open the repository  Settings > Pages. Under Source choose
   "Deploy from a branch", pick the main branch and the / (root) folder, Save.
5. After a minute it shows your address, like
      https://YOURNAME.github.io/mmd-assets/
   Open it, and log in with your username (just the part before @mmd.local)
   and your password.


PART 3 - LET ADMINS ADD STAFF INSIDE THE APP (Edge Function)
This small program runs inside Supabase. It is what allows the "Add user" and
"Reset password" buttons to work. The secret service key stays inside Supabase
and is never in the website or on GitHub.
Easiest way (no installs):
1. In Supabase open  Edge Functions  and choose to create / deploy a new function.
2. Name it exactly:  admin-users
3. Open supabase/functions/admin-users/index.ts from this folder in Notepad,
   copy everything, paste it into the editor in Supabase, and Deploy.
4. Leave "Verify JWT" switched ON.
The function gets the settings it needs from Supabase automatically.
Only if you changed EMAIL_DOMAIN in config.js from mmd.local: also add a secret
named EMAIL_DOMAIN with the same value (Edge Functions > Secrets).
(Command line alternative:  supabase functions deploy admin-users )

ADDING STAFF (inside the app, once Part 3 is done)
1. Log in as an admin and open  Users > Add user.
2. Type their full name, a username, a role and a first password, then Create.
     Viewer = look only      Editor = add, edit, check out/in, import
     Admin  = everything, including delete, settings and managing users
3. Give the person their username and password. They log in with the username
   and can change the password under "My account".
Forgot a password: an admin opens Users and presses "Reset password".
To stop someone logging in: press Disable on the Users page (Enable brings
them back).
(Your own first admin account is the only one made in the Supabase dashboard.)


MOVING YOUR DATA IN
In your old system export the assets to Excel, then in this app use Import.
(People, history and settings do not carry over.)


BACKUPS
- Export to Excel from the Assets list regularly. Keep copies safe.
- Supabase has its own backups on some plans. Check your plan.
- Everything lives in your Supabase project, not in GitHub.


GOOD TO KNOW
- Everyone sees the same live data. Screens refresh every few seconds.
- If two people save the same asset at the same moment, the last save wins.
- Roles are enforced by the database: viewers cannot change anything, and only
  admins can delete, change settings, or manage users.
- Free Supabase projects can be paused when they are not used for a while.
  Check Supabase's current free plan rules before relying on it for daily work.
- If the login page says "Almost ready", config.js still has the placeholder
  values.
- "Wrong username or password": check that the email in Supabase is exactly
  username@mmd.local and that "Auto Confirm User" was ticked.
- "Waiting for an admin to enable it": the account was made outside the app.
  An admin presses Enable on the Users page.
- "The admin-users function is not set up yet": do Part 3.
