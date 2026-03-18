# End-to-end guide: See the full project working

Follow these steps **after you’ve written and saved your Influencer Description**. This takes you from “description saved” to seeing the complete flow.

---

## Step 1: Save your Influencer Description (you did this)

- In the **Influencer Description** card, click **Edit**, type your niche/description (e.g. “Fitness influencer focused on home workouts…”), then click **Save Changes**.
- You should see: **“Description saved successfully!”**

---

## Step 2: First image is generated automatically

- As soon as you save the description **for the first time**, the app calls the backend to generate a **preview image**.
- You’ll see:
  - **“Generating image…”** with a spinner and progress in the **Daily Content Creation** card.
  - Then the **Generated Image Preview** area shows your image (or a placeholder if `MOCK_OPENAI=true`).
  - An alert: **“Preview image generated”** or **“Content generated successfully!”**
- If the backend is not running or returns an error, you’ll get an alert; make sure `npm run server` is running and `.env` is correct.

---

## Step 3: Check the generated image and prompt

- In **Daily Content Creation**:
  - Your generated image is shown in the preview box.
  - You can click **Regenerate Image** to generate again.  
    **Note:** The backend allows only **one content per day** per user. So:
    - First time: you get a **preview**.
    - Same day: “Regenerate” may respond with **“Content already generated for today”** (wait until the next day for a new one, or test with a new user).

---

## Step 4: Scroll to Content History

- Scroll down to the **Content History** section (below the progress bar).
- You should see at least one row: **date**, **type** (preview/post), and a short **prompt** (and thumbnail if available).
- This confirms that content is stored in the database and loaded by the app.

---

## Step 5: Try the rest of the dashboard (UI only for now)

- **Today’s Caption & Hashtags** – Edit and **Save Caption** (saves in the browser only; backend integration is planned).
- **Scheduled Post** – Shows “Post Scheduled for: 10:00 AM” and **Pause / Resume Auto-Posting** (UI only; real scheduling is planned).
- **Post Now** – Shows “Posting to Instagram now…” (placeholder; real Instagram posting is planned).
- **Open Instagram Profile** – Opens your Instagram profile in a new tab (uses your username).

---

## Step 6: Daily automatic generation (backend)

- The **server** runs a **scheduler** that once per day:
  - Finds active users with an influencer description.
  - If “today” is after the last generated date, it generates **one new post** and saves it.
- To see a new automatic post:
  - Keep the server running (`npm run server`).
  - Wait until the next calendar day (or change the server’s date logic for testing).
  - Refresh the dashboard and check **Content History** and **Daily Content Creation** for the new entry.

---

## Quick checklist

| Step | What you do | What you see |
|------|-------------|--------------|
| 1 | Save Influencer Description | “Description saved successfully!” |
| 2 | (Automatic) First save triggers generation | Spinner → image in Daily Content Creation + alert |
| 3 | Look at image; optionally click Regenerate | Image preview; or “Content already generated for today” |
| 4 | Scroll to Content History | At least one row with date, type, prompt |
| 5 | Use Caption, Schedule, Post Now, Open Profile | UI responses; no real post yet |
| 6 | Leave server running; next day | New row in Content History (automatic daily post) |

---

## If something doesn’t work

- **No image after save**  
  - Backend running? (`npm run server` in a separate terminal.)  
  - Check browser console (F12) and server terminal for errors.  
  - With `MOCK_OPENAI=true` you get a small placeholder image; with `MOCK_OPENAI=false` you need a valid `OPENAI_API_KEY`.

- **“Content already generated for today”**  
  - Expected: one content per user per day. Try again tomorrow or use another user.

- **Content History empty**  
  - Generate at least once (Steps 1–2). Then refresh the page; history loads on dashboard load.

You’ve now seen the full flow: **description → first preview → history → optional regenerate and daily auto-generation.**
