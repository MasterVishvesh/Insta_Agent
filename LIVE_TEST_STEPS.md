# Live Test Steps (with your local PostgreSQL)

Follow these steps in order to run and test the app on your machine.

---

## Checklist

### 1. Ensure PostgreSQL is running

- Start the **PostgreSQL** service (Windows: Services → find "PostgreSQL" → Start, or use pgAdmin / your installer’s "Start Server").
- Default port is **5432**. If yours is different, you’ll use it in step 4.

---

### 2. Create the database

**Option A – Command line (if `psql` is in your PATH):**

```bash
psql -U postgres
```

Then in the `psql` prompt:

```sql
CREATE DATABASE instagram_agent;
\q
```

**Option B – pgAdmin:**

- Connect to your server → Right‑click **Databases** → **Create** → **Database**
- Name: `instagram_agent` → **Save**

---

### 3. Install project dependencies

In the project root (folder containing `package.json`):

```bash
npm install
```

---

### 4. Create and edit `.env` (required changes for your PostgreSQL)

Create a `.env` file in the **project root** (same folder as `package.json`).

- If `.env` doesn’t exist, copy from the example:

  ```bash
  copy .env.example .env
  ```

- Open `.env` and set/check these. **Change only what applies to your system:**

| Variable         | What to do |
|------------------|------------|
| `DATABASE_URL`   | **Must match your PostgreSQL.** Format: `postgresql://USERNAME:PASSWORD@HOST:PORT/instagram_agent` <br>• Replace `USERNAME` (often `postgres`). <br>• Replace `PASSWORD` with your Postgres password. <br>• `HOST` = `localhost` if Postgres is on this PC. <br>• `PORT` = `5432` (or your port if different). |
| `PORT`           | Backend port; default `5000` is fine unless it’s already in use. |
| `JWT_SECRET`     | Any random string for dev; e.g. `dev-secret-change-me`. |
| `MOCK_OPENAI`    | `true` = test without OpenAI (fake prompt/image). `false` = use real OpenAI (need key). |
| `OPENAI_API_KEY` | Only needed if `MOCK_OPENAI=false`. Leave empty or set `sk-proj-...`. |
| `VITE_API_URL`   | Must point to your backend. If backend is on port 5000: `http://localhost:5000/api`. |

**Example `.env` (adjust username/password/port to yours):**

```env
PORT=5000
DATABASE_URL=postgresql://postgres:YOUR_POSTGRES_PASSWORD@localhost:5432/instagram_agent
JWT_SECRET=dev-secret-change-me
MOCK_OPENAI=true
OPENAI_API_KEY=
VITE_API_URL=http://localhost:5000/api
```

---

### 5. Start the backend server

In the project root:

```bash
npm run server
```

**Expected:** Logs like “Connected to PostgreSQL database”, “Database tables initialized successfully”, “Server is running on port 5000”.  
If you see a connection error, fix `DATABASE_URL` in `.env` (step 4) and try again.

---

### 6. Start the frontend (new terminal)

Open a **second** terminal in the project root and run:

```bash
npm run dev
```

**Expected:** “Local: http://localhost:5173” (or similar).

---

### 7. Test in the browser

1. Open **http://localhost:5173** in your browser.
2. **Sign up:** Create Account → fill Full Name, Username, Email, Password (min 6 chars) → submit.
3. **Log in** with the same email and password.
4. **Set influencer description:** In the dashboard, edit the description (e.g. “Tech news and daily tips”), save.  
   - With `MOCK_OPENAI=true` you’ll get a mock prompt and a small placeholder image.
5. **Optional:** Call `GET http://localhost:5000/api/health` and `GET http://localhost:5000/api/test-db` to confirm backend and DB.

---

## Quick reference – what you must change for your PostgreSQL

1. **Create DB:** `instagram_agent` (step 2).  
2. **In `.env`:**
   - `DATABASE_URL` → your Postgres **username**, **password**, and **port** (if not 5432).  
   - Leave `VITE_API_URL=http://localhost:5000/api` unless you changed `PORT`.  
3. **Start backend** then **frontend**, then open **http://localhost:5173**.

---

## If something fails

- **“Cannot connect to database”** → Postgres running? Correct username/password/port in `DATABASE_URL`? Database `instagram_agent` created?  
- **“Port 5000 already in use”** → Change `PORT` in `.env` (e.g. `5001`) and set `VITE_API_URL=http://localhost:5001/api`.  
- **Frontend can’t reach API** → Backend running? `VITE_API_URL` in `.env` matches the backend port (e.g. `http://localhost:5000/api`).
