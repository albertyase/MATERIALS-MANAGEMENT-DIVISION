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
     - Sign-ups: turn ON "Allow new users to sign up".
   (New people can ask for an account on the login page. Their account stays
   locked until an admin presses Enable, so a stranger sees nothing.)
4. Create YOUR account first:
     Authentication > Users > Add user > Create new user
       Email:    your real email, for example yourname@gmail.com
       Password: choose a strong password
       Tick "Auto Confirm User", then Create.
   The very first account becomes the Admin automatically.
   Use a REAL email you can open (such as Gmail). It is how you get a code if
   you ever forget your password.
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
   Open it, and log in with your email and your password.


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

PART 4 - EMAIL CODES FOR "FORGOT PASSWORD" (Gmail)
When someone presses "Forgot password?", the app emails them a code. For that to
work, Supabase must be able to send email, and the account must have a real
email address.

A) Make a Gmail "App password" (the sender)
   1. Sign in to the Gmail account that will send the codes (use a dedicated
      one, for example mmd.assets.noreply@gmail.com).
   2. Google Account > Security > turn on 2-Step Verification.
   3. Google Account > Security > App passwords (search for "App passwords"),
      create one named "Supabase" and copy the 16-letter password.
B) Tell Supabase to send mail through Gmail
   1. Supabase > Authentication > Emails > SMTP Settings (the name may differ),
      turn on "Enable custom SMTP".
   2. Sender email: the Gmail address.   Sender name: MMD Assets
   3. Host: smtp.gmail.com   Port: 465
   4. Username: the full Gmail address.  Password: the 16-letter app password.
   5. Save.
   (Without custom SMTP, Supabase's built-in email is very limited and may only
   send to your own team, so codes would not reach your staff.)
C) Make the email show the code
   1. Supabase > Authentication > Emails > Templates > "Reset Password".
   2. Replace the message with:
        <h2>Your MMD Assets code</h2>
        <p>Your code is: <b>{{ .Token }}</b></p>
        <p>It expires soon. If you did not ask for it, ignore this email.</p>
   3. Save.
D) Test it: log out, press "Forgot password?", type your email, press Send code,
   open the email, type the code with a new password.

Good to know:
- Accounts need a real email. Staff log in with their email (or a username if
  the account was made the old way, as name@mmd.local).
- Old accounts ending in @mmd.local have no real mailbox, so they cannot get a
  code. An admin presses "Reset password" on the Users page for them.
- Gmail limits how many emails per day a normal account can send. That is
  plenty for a team, but codes can be delayed if you send hundreds.
- If codes go to Spam, ask staff to mark them "Not spam".

ADDING STAFF (inside the app, once Part 3 is done)
There are two ways. Use either one.

A) The admin creates the account
   1. Log in as an admin and open  Users > Add user.
   2. Type their full name, their EMAIL, a role and a first password, then Create.
   3. Give the person their email and password.

B) The person asks for an account
   1. On the login page the person presses "Create account", types their full
      name, their email and a password, and presses Create account.
   2. The admin sees a number on "Users" in the menu. Open Users, find the new
      person marked "(waiting or disabled)", check the name, press Enable and
      choose a role.
   3. Tell the person they can log in now.

Roles:  Viewer = look only
        Editor = add, edit, check out/in, import
        Admin  = everything, including delete, settings and managing users
Staff can change their own password under "My account".

FORGOT PASSWORD
1. On the login page press "Forgot password?" and type the account's email.
2. Open the email, copy the code, type it with a new password, and press
   Change password. Then log in with the new password.
3. If there is no code (old @mmd.local account, or email not set up), an admin
   presses Reset password on the Users page and gives a new one.

To stop someone logging in: press Disable on the Users page (Enable brings
them back). Your own first admin account is the only one made in the
Supabase dashboard.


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
- "Wrong email, username or password": check the spelling. In Supabase open
  Authentication > Users and check the email, and that "Auto Confirm User" was
  ticked.
- "Waiting for an admin to enable it": a new account must be approved. An admin
  presses Enable on the Users page.
- "Creating accounts is turned off": switch ON "Allow new users to sign up" in
  Supabase Authentication.
- "The admin-users function is not set up yet": do Part 3.
