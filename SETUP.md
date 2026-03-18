# Quick Setup Guide

## Step-by-Step Setup Instructions

### 1. Install Dependencies
```bash
npm install
```

### 2. Set Up PostgreSQL Database

#### Option A (Recommended): Docker (no local Postgres install)

If you have Docker Desktop installed, from the project root run:

```bash
docker compose up -d
```

This starts Postgres on `localhost:5432` with:
- user: `postgres`
- password: `postgres`
- database: `instagram_agent`

**Option A: Using psql command line**
```bash
psql -U postgres
```
Then run:
```sql
CREATE DATABASE instagram_agent;
\q
```

**Option B: Using pgAdmin**
- Open pgAdmin
- Right-click on "Databases" → "Create" → "Database"
- Name it `instagram_agent`
- Click "Save"

### 3. Configure Backend Environment

Create a `.env` file in the project root (same folder as `package.json`).
You can copy from `.env.example`:

```bash
copy .env.example .env
```

Minimum required values:
```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/instagram_agent
PORT=5000
JWT_SECRET=dev-secret-change-me
```

**Important:** 
- Update the `DATABASE_URL` with your actual PostgreSQL credentials if different
- Format: `postgresql://username:password@host:port/database_name`
- If you don't have an OpenAI key yet, keep `MOCK_OPENAI=true` in `.env` so you can test the app end-to-end.

### 4. Configure Frontend Environment (Optional)

The frontend reads `VITE_API_URL` from the same root `.env` file. If you copied `.env.example`, it's already set.

### 5. Start the Backend Server

```bash
npm run server
```

You should see:
```
Connected to PostgreSQL database
Database tables initialized successfully
Server is running on port 5000
```

### 6. Start the Frontend (in a new terminal)

```bash
npm run dev
```

### 6b. Start Backend + Frontend together (optional)

```bash
npm run dev:all
```

### 7. Test the Application

1. Open `http://localhost:5173` in your browser
2. Click "Create Account" to sign up
3. Fill in the form and create an account
4. The account will be saved in PostgreSQL
5. You can now login with your credentials

## Troubleshooting

### "Cannot connect to database"
- Make sure PostgreSQL is running
- Check your database credentials in `.env`
- Verify the database exists

### "Port 5000 already in use"
- Change the `PORT` in `.env` to a different port (e.g., 5001)
- Update `VITE_API_URL` in `.env` to match the new port

### "Module not found" errors
- Run `npm install` again
- Make sure you're in the project root directory

## Database Verification

To verify your data is being saved:

```bash
psql -U postgres -d instagram_agent
```

Then run:
```sql
SELECT id, full_name, username, email, created_at FROM users;
```

You should see all registered users.

