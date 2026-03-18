# Instagram Auto-Post Setup Guide

This app posts scheduled content (image + caption + hashtags) to Instagram using **Meta's Instagram Graph API**. Follow these steps to connect your account and get real posts.

---

## 1. Meta / Facebook requirements

- A **Facebook account**
- A **Facebook Page** (create one at [facebook.com/pages](https://www.facebook.com/pages))
- An **Instagram Business or Creator** account linked to that Page  
  (In **Meta Business Suite** or **Page settings → Instagram**, connect your Instagram account to the Page.)

---

## 2. Create a Meta App

1. Go to [developers.facebook.com](https://developers.facebook.com) and sign in.
2. **My Apps** → **Create App** → choose **Business** (or **Other** if you prefer).
3. Name the app (e.g. "My Instagram Scheduler") and create it.
4. In the app dashboard, go to **App settings → Basic** and note:
   - **App ID**
   - **App Secret** (click **Show**, then copy)

---

## 3. Add Instagram Graph API and permissions

1. In the app, open **App Dashboard** → **Add Products**.
2. Add **Instagram Graph API** (and **Facebook Login** if you use the built-in OAuth).
3. Go to **App Review** (or **Use cases**) and request these permissions if needed:
   - `instagram_basic`
   - `instagram_content_publish`
   - `pages_show_list`
   - `pages_read_engagement`
4. For development, add **Test users** or use your own account as **Admin/Developer** so you can approve the app for yourself.

---

## 4. Configure OAuth redirect URI

1. **Facebook Login** (or **Instagram Graph API**) → **Settings**.
2. Under **Valid OAuth Redirect URIs** add **exactly**:
   - Local: `http://localhost:5000/api/instagram/callback`
   - Production: `https://YOUR-BACKEND-DOMAIN/api/instagram/callback`
3. Save.

---

## 5. Environment variables

Add to your `.env` (see `.env.example` for reference):

```env
# Meta App (from step 2)
META_APP_ID=your_app_id
META_APP_SECRET=your_app_secret

# Public URL of your backend (Meta will call this to fetch the image)
# Local: use ngrok or similar so Meta can reach your machine
# Example: https://abc123.ngrok.io
PUBLIC_APP_URL=https://your-backend-domain.com

# Optional: secret key for image URL so only your server can build valid links
# If set, image URLs will be: .../api/content/image/123?key=SECRET
INSTAGRAM_IMAGE_SECRET=your_random_secret_string

# Frontend URL (where to redirect after Connect Instagram)
FRONTEND_URL=http://localhost:5173
```

- **PUBLIC_APP_URL** must be **HTTPS** in production (Meta requires it for `image_url`).
- For local testing, run something like `ngrok http 5000` and set `PUBLIC_APP_URL=https://xxxx.ngrok.io`.
- **INSTAGRAM_IMAGE_SECRET**: set a long random string so only your server can generate valid image URLs.

---

## 6. Connect Instagram in the app

1. Log in to your app.
2. Open **Dashboard** (or wherever you add “Connect Instagram”).
3. Call the backend to start OAuth:
   - **GET** `/api/instagram/connect` with header **Authorization: Bearer &lt;your_jwt&gt;**
   - Or in the UI: link/button that opens:  
     `https://your-backend.com/api/instagram/connect` (with the user already logged in so the request sends the JWT).
4. You’ll be sent to Facebook to log in and approve the app.
5. After approval, you’re redirected to `/api/instagram/callback`, which saves the token and **instagram_user_id** for your user and redirects to the frontend (e.g. `FRONTEND_URL/dashboard?instagram=connected`).

---

## 7. Check connection status

- **GET** `/api/instagram/status` with **Authorization: Bearer &lt;jwt&gt;**  
  Returns `{ "connected": true }` or `{ "connected": false }`.  
  Use this to show “Connected to Instagram” or “Connect Instagram” in the UI.

---

## 8. How posting works

- At the **posting hour** (e.g. 10:00), the scheduler picks today’s pending content.
- For each user who has **instagram_access_token** and **instagram_user_id**:
  1. Builds the **public image URL**:  
     `PUBLIC_APP_URL/api/content/image/{contentId}?key=INSTAGRAM_IMAGE_SECRET`
  2. Calls Meta: **create container** (image_url + caption) then **media_publish**.
  3. On success, marks the content as **posted** in your DB.

If a user has not connected Instagram, the job skips them and does **not** mark the content as posted (so you can connect later and post manually or wait for the next run).

---

## 9. Optional: “Connect Instagram” button in the UI

- **If not connected:** show a button “Connect Instagram” that opens in the same or new window:  
  `GET /api/instagram/connect` (with the JWT sent via cookie or by having the user click a link that your backend serves with the JWT in the redirect).
- **If connected:** show “Connected to Instagram” and optionally “Disconnect” (call a backend route that clears `instagram_access_token` and `instagram_user_id` for the user).

---

## 10. Troubleshooting

| Issue | What to check |
|-------|----------------|
| “Instagram not connected” | User has not completed OAuth or token not saved. Check `users.instagram_user_id` and `instagram_access_token`. |
| “PUBLIC_APP_URL not configured” | Set `PUBLIC_APP_URL` in `.env` and restart the server. |
| “No Facebook Page found” | User must have a Facebook Page and have linked it in the app. |
| “Instagram Business account not linked” | In Meta Business Suite, connect the Instagram account to the Page. |
| Create container / Publish errors | Check Meta’s error message. Common: invalid token, wrong permissions, or `image_url` not reachable (use HTTPS and ensure PUBLIC_APP_URL is reachable from the internet). |
| Image not loading | Ensure `/api/content/image/:id?key=SECRET` returns the image when opened in a browser (same URL the backend uses). |

---

## Summary

1. Create Meta App, add Instagram Graph API, set redirect URI, add env vars.
2. User connects via **GET /api/instagram/connect** (with JWT).
3. Scheduler uses **PUBLIC_APP_URL** + image route and Meta API to post at the posting hour.
4. Use **GET /api/instagram/status** to show connection state in the UI.
