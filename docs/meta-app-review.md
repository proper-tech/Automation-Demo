# Meta App Review kit (Агент Про)

Everything needed to get **Advanced Access** for `pages_show_list`, `pages_manage_posts` and
`pages_read_engagement`, so agents who are not app admins or testers can post to their own Pages.

Replace `https://YOUR-DOMAIN` below with the real address once the app is hosted.

## 0. Before you start (blockers)

1. **The app must be online on HTTPS.** Meta reviewers have to open and use it. It can still use the
   JSON files in `data/` for now, as long as it runs on **one server with a persistent disk**
   (a small VPS, Render or Railway with a disk). Serverless hosting such as Vercel will lose the files.
2. **Business verification.** Advanced Access needs a verified business in Meta Business Suite
   (Business settings → Security Center → Start verification). Have your company registration
   certificate (улсын бүртгэлийн гэрчилгээ), address and phone ready. This can take several days, so start it first.
3. **Set these in the server's environment** (see `.env.example`):

   ```
   FB_APP_ID=...
   FB_APP_SECRET=...
   APP_URL=https://YOUR-DOMAIN
   CONTACT_EMAIL=support@your-domain   # shown on the Privacy, Terms and Data deletion pages
   LEGAL_OPERATOR_NAME=Your company LLC
   ```

## 1. URLs to paste into Meta's dashboard

| Field | Value |
| --- | --- |
| Privacy Policy URL | `https://YOUR-DOMAIN/privacy?lang=en` |
| Terms of Service URL | `https://YOUR-DOMAIN/terms?lang=en` |
| User data deletion → Data deletion callback URL | `https://YOUR-DOMAIN/api/facebook/data-deletion` |
| (if it asks for instructions instead) Data deletion instructions URL | `https://YOUR-DOMAIN/data-deletion?lang=en` |
| App domain | `YOUR-DOMAIN` |
| Site URL (Website platform) | `https://YOUR-DOMAIN/` |
| Valid OAuth Redirect URI (Facebook Login settings) | `https://YOUR-DOMAIN/api/auth/callback` |

The pages are bilingual: Mongolian by default, English with `?lang=en`.

## 2. Step by step in developers.facebook.com

1. **App settings → Basic**
   - Fill in Privacy Policy URL, Terms of Service URL, App domain, contact email.
   - **User data deletion:** choose *Data deletion callback URL* and paste the callback URL above.
   - **App icon:** 1024×1024 PNG, with no Facebook logo or "f" in it.
   - **Category:** Business and Pages.
   - Add Platform → Website → Site URL.
   - Save.
2. **Use cases → "Manage everything on your Page" → Customize**
   - Make sure `pages_show_list`, `pages_manage_posts` and `pages_read_engagement` are added.
   - Under Facebook Login settings, add the Valid OAuth Redirect URI above and save.
3. **App settings → Basic → Business portfolio / Verification**: connect the app to your verified business.
4. **Make a real test call for each permission** (Meta requires one in the last 30 days):
   on the live site, log in with Facebook as an app admin, load your Pages, publish one test post and
   open the scheduled posts list. That covers all three. Wait up to 2 days for the calls to show in the dashboard.
5. **Create a reviewer account in our app** (Meta reviewers log in to Facebook with their own test users,
   but they need an Агент Про account): sign up on the live site with e.g. `reviewer@YOUR-DOMAIN`, and
   create one listing marked "Бэлэн" (Ready) with 2–3 photos so they have something to post.
6. **Record the screencast** (section 4).
7. **App Review → Requests → New request.** Add the three permissions. For each one, paste its own
   usage text from section 3 (Meta rejects copy-pasted text across permissions) and upload the screencast.
8. **Reviewer instructions:** paste section 5.
9. **Data handling questions:** answer using section 6.
10. Accept the Platform terms and **Submit**. A decision usually comes within about a week.
11. After approval, switch the app to **Live** mode (top of the dashboard).

## 3. Per-permission usage notes (paste one per permission)

### pages_show_list

> Agent Pro is a workspace for real estate agents in Mongolia. Each agent manages their own business
> Facebook Page. After the agent logs in with Facebook on our "Facebook post" screen, we call
> `GET /me/accounts` to list the Pages they manage (ID, name, category, profile picture) together with each
> Page's access token. The list is shown as selectable cards so the agent can choose which of their Pages a
> property listing should be published to. Without this permission the agent cannot pick a Page and
> nothing can be posted. We do not store the Page list or tokens on our server; they stay in the agent's
> browser for that session.

### pages_manage_posts

> Agents create property listings (photos, price, district, description) in our app. On the "Facebook post"
> screen the agent selects one or more of their own Pages and presses "Publish" (Нийтлэх). We then upload the
> listing photos to `/{page-id}/photos` as unpublished photos and create one feed post with
> `POST /{page-id}/feed` containing the listing text and the photos. The agent can also choose a date and time
> to schedule the post (`scheduled_publish_time`, 10 minutes to 30 days ahead) and can cancel a scheduled post
> from the list, which calls `DELETE /{post-id}`. We only publish when the agent presses Publish or schedules a post;
> nothing is published automatically or without the agent's action, and we never edit or delete posts the agent
> did not create in our app.

### pages_read_engagement

> We use this permission to read Page content needed to show the agent the result of their own actions:
> (1) the Page fields (name, category, picture) shown on the Page selection cards, (2) the `permalink_url` of a
> post right after it is published, so we can show the agent a "View on Facebook" link, and (3) the list of the
> Page's scheduled posts from `/{page-id}/scheduled_posts` (message, picture, scheduled time) so the agent can
> see what is queued and cancel a post. We do not read comments, reactions or other people's content, and we do
> not store any of this data.

## 4. Screencast script

Rules from Meta: 1080p or better, screen width 1440 or less, **no audio**, mouse instead of keyboard where
possible, a large cursor, and **English captions** because our UI is in Mongolian. Show the person granting
each permission and then using each one. Aim for 3 to 4 minutes, one video covering all three permissions.

Tools: OBS or the Windows/macOS screen recorder, then add captions as text overlays (CapCut, Clipchamp or
iMovie). Use a test Facebook account that is an admin of a test Page, in a fresh browser window.

| # | What to do on screen | Caption to overlay |
| --- | --- | --- |
| 1 | Open `https://YOUR-DOMAIN/?lang=en`. Pause 2 s. | "Agent Pro: a workspace for real estate agents in Mongolia. The interface is in Mongolian; captions explain each step." |
| 2 | Click **Log in** (Нэвтрэх), sign in with the reviewer account. | "The agent logs in to their Agent Pro account." |
| 3 | Click **Миний зарууд** (My listings) and open a listing that has photos. | "An agent's property listing: photos, price, district and description." |
| 4 | Click **Facebook-т** on that listing. | "The agent chooses to publish this listing to Facebook." |
| 5 | On the Facebook post screen, point at the text under the blue button, then click **Facebook-ээр нэвтрэх**. | "Step 1: the agent connects their Facebook account. 'Facebook-ээр нэвтрэх' = 'Log in with Facebook'." |
| 6 | Facebook's login dialog opens. Log in, and **slowly** show the permissions screen. Choose the test Page, continue and approve. | "The agent grants pages_show_list, pages_manage_posts and pages_read_engagement for the Page they manage." |
| 7 | Back in the app, the Page cards appear. Hover over them. | "pages_show_list: we list the Pages the agent manages. pages_read_engagement: we read each Page's name, category and picture." |
| 8 | Click the test Page card to select it. | "The agent selects the Page to publish to." |
| 9 | Scroll to the composer: show the listing text and photos already filled in. | "The post text and photos come from the agent's listing." |
| 10 | Click **Нийтлэх (1)** (Publish). Wait for the green success message. | "pages_manage_posts: the post is published to the selected Page only when the agent clicks 'Publish'." |
| 11 | Click the **link to the post** in the success message. The Facebook post opens in a new tab. Show it. | "pages_read_engagement: we read the new post's link so the agent can view it on Facebook." |
| 12 | Back in the app, tick **Хуваарьт пост** (Scheduled post), pick a time tomorrow, click **Хуваарьт оруулах (1)** (Schedule). | "pages_manage_posts: the agent can also schedule a post for later." |
| 13 | Scroll to section 4, **Хуваарьт постууд** (Scheduled posts), click **Шинэчлэх** (Refresh). | "pages_read_engagement: we list the Page's scheduled posts so the agent can review them." |
| 14 | Click **Устгах** (Delete) on the scheduled post. It disappears. | "pages_manage_posts: the agent can cancel a scheduled post." |
| 15 | Click **Салгах** (Disconnect). | "The agent can disconnect Facebook at any time. Tokens are kept only in the agent's browser, never on our server." |
| 16 | Open `https://YOUR-DOMAIN/privacy?lang=en`, scroll slowly, then `/data-deletion?lang=en`. | "Our privacy policy and data deletion instructions." |

## 5. Reviewer instructions (paste into the submission)

> 1. Open https://YOUR-DOMAIN/login
> 2. Log in to Agent Pro with: email `reviewer@YOUR-DOMAIN`, password `REVIEWER-PASSWORD`.
>    (This is an Agent Pro account, not a Facebook account. Use your own Facebook test user that is an admin of a test Page.)
> 3. In the left menu click "Миний зарууд" (My listings), then the "Facebook-т" button on the sample listing.
> 4. Click the blue "Facebook-ээр нэвтрэх" (Log in with Facebook) button and grant the permissions for your test Page.
> 5. Your Pages appear as cards (pages_show_list). Click one to select it.
> 6. Click "Нийтлэх" (Publish). The listing is published to your Page (pages_manage_posts), and a link to the new post appears (pages_read_engagement).
> 7. Optional: tick "Хуваарьт пост" (Scheduled post), choose a time, click "Хуваарьт оруулах" (Schedule), then in section 4 "Хуваарьт постууд" click "Шинэчлэх" (Refresh) to view it and "Устгах" (Delete) to cancel it.
> The interface is in Mongolian; the screencast has English captions for each step.

## 6. Data handling answers (for the questionnaire)

- **Data processors / service providers with access to Platform Data:** our hosting provider only.
  (Anthropic receives listing text and photos only, not Facebook data.)
- **Who is responsible for Platform Data:** your registered company (same as LEGAL_OPERATOR_NAME).
- **Platform Data stored on servers:** none. Facebook tokens stay in the agent's browser; Page tokens
  are passed through per request and not stored.
- **Requests from public authorities in the last 12 months:** answer truthfully (most likely "No").
- **Policies for handling authority requests:** yes, required by law only; documented in the privacy policy (section 5).

## 7. What's in the code

| Path | Purpose |
| --- | --- |
| `/` | Public home page for signed-out visitors (Mongolian / English) with links to the legal pages |
| `/privacy`, `/terms` | Privacy policy and terms, bilingual (`?lang=en`) |
| `/data-deletion` | Deletion instructions, and the status page for a Meta deletion confirmation code (`?code=…`) |
| `POST /api/facebook/data-deletion` | Meta's data deletion callback: verifies `signed_request` with the App Secret, records the request, returns `{ url, confirmation_code }` |
| Settings → Бүртгэл устгах | Agent deletes their account and all their data (password required) |
| Facebook post screen | Short disclosure under the login button about what is requested and where tokens are kept |
