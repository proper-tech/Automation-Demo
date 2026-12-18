# Putting Agent Pro online (Supabase + Vercel)

The app keeps all its data in a PostgreSQL database and its photos in file storage.
This guide uses **Supabase** for both and **Vercel** for hosting. Both have free plans
that are enough for a pilot with a few agents.

You need about 20 minutes. Nothing secret goes in the repository: keys live only in
`.env.local` on your computer and in Vercel's settings.

---

## 1. Create the Supabase project (database + photo storage)

1. Sign up at <https://supabase.com> and click **New project**.
2. Pick a name (for example `agent-pro`), set a strong **database password** and save it in
   your password manager, and choose the region **Southeast Asia (Singapore)**, the closest to Mongolia.
3. When the project is ready, collect three values:
   - **DATABASE_URL**: click **Connect** (top of the project page) → **Transaction pooler**.
     Copy the URI (it uses port `6543`) and replace `[YOUR-PASSWORD]` with your database password.
   - **SUPABASE_URL**: **Project Settings → API** (or **Data API**) → Project URL,
     like `https://abcd1234.supabase.co`.
   - **SUPABASE_SERVICE_ROLE_KEY**: **Project Settings → API Keys** → the **secret** key
     (`sb_secret_…`), or the legacy `service_role` key. Treat it like a password:
     it can read and change everything.

## 2. Create the tables and the photo bucket

On your computer, in the project folder:

```bash
cp .env.example .env.local      # then fill in DATABASE_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
npm install
npm run db:setup
```

You should see `✓ Database tables are ready.` and `✓ Created public storage bucket "listing-photos".`
It is safe to run `npm run db:setup` again at any time.

### Bring over existing data (only if you used the app before)

If your computer has a `data/` folder from the old version (with `agents.json`, `listings.json` and so on),
copy it into the database and photo storage:

```bash
npm run db:import
```

Agents keep their passwords, listings, clients and viewings. Everyone logs in once more afterwards.

## 3. Put the site on Vercel

1. Sign up at <https://vercel.com> with your GitHub account.
2. **Add New → Project** → import `proper-tech/Automation-Demo`. Vercel detects Next.js; keep the defaults.
3. Before clicking **Deploy**, open **Environment Variables** and add:

   | Name | Value |
   | --- | --- |
   | `DATABASE_URL` | from step 1 |
   | `SUPABASE_URL` | from step 1 |
   | `SUPABASE_SERVICE_ROLE_KEY` | from step 1 |
   | `AUTOMATION_API_KEY` | a long random string (only if you use the Facebook automation) |
   | `FB_APP_ID`, `FB_APP_SECRET` | from your Facebook app (optional, for "Log in with Facebook") |
   | `ANTHROPIC_API_KEY` | optional, turns on the AI description writer |

4. Click **Deploy**. When it finishes you get an address like `https://automation-demo.vercel.app`.
5. Add one more variable, `APP_URL`, set to that address (or your own domain), and
   **Redeploy** from the Deployments tab.
6. In **Project Settings → Functions → Function Region**, pick **Singapore (sin1)** so the site
   sits next to the database. This makes every page noticeably faster.

Then open the address, go to `/signup`, and create the first agent account.

### Facebook login on the live site

In your Facebook app (developers.facebook.com → your app → Facebook Login → Settings), add
`https://<your-address>/api/auth/callback` to **Valid OAuth Redirect URIs**.

### Your own domain (optional)

Vercel → Project → **Settings → Domains** → add, for example, `app.youragency.mn` and follow the DNS
instructions. Afterwards update `APP_URL` and the Facebook redirect URI to the new address.

---

## How agent data is kept apart

- Every listing, client, viewing, photo and AI usage row stores the agent who owns it, and every
  query the app runs filters by the logged-in agent. One agent cannot read, change or delete another
  agent's data, or attach another agent's photos to a listing.
- Row Level Security is switched on for every table with no public policies, so the Supabase public API
  (the "anon"/"publishable" key) can read nothing. Only the server, using `DATABASE_URL`, reaches the data.
- Listing photos are in a **public** bucket with random file names, because they are shown on public
  listing pages and sent to Facebook anyway.

## Good to know

- **Plans.** Vercel's free Hobby plan is meant for non-commercial use; once real agents rely on the site,
  move to Vercel Pro. Supabase's free plan pauses a project after a week with no activity; Supabase Pro
  avoids that and adds daily backups.
- **Backups.** On the free plan, download a backup now and then from Supabase → Database → Backups,
  or with `pg_dump "$DATABASE_URL" > backup.sql`.
- **Photo size.** Hosting limits each upload request to about 4.5 MB, so the listing form sends photos
  one at a time and shrinks any photo over 3 MB in the browser before uploading.
- **Local development** uses the same `.env.local`. Without `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`,
  photos are saved in `data/uploads/` on your computer instead (fine for testing, not for Vercel).
