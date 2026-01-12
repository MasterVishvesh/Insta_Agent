# Quick Setup Guide

## Step-by-Step Setup Instructions

### 1. Install Dependencies
```bash
npm install
```

### 2. Set Up PostgreSQL Database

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

Create `server/.env` file:
```env
DATABASE_URL=postgresql://postgres:Admin@localhost:5432/instagram_agent
PORT=5000
```

**Important:** 
- Update the `DATABASE_URL` with your actual PostgreSQL credentials if different
- Format: `postgresql://username:password@host:port/database_name`

### 4. Configure Frontend Environment (Optional)

Create `.env` in the root directory:
```env
VITE_API_URL=http://localhost:5000/api
```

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

### 7. Test the Application

1. Open `http://localhost:5173` in your browser
2. Click "Create Account" to sign up
3. Fill in the form and create an account
4. The account will be saved in PostgreSQL
5. You can now login with your credentials

## Troubleshooting

### "Cannot connect to database"
- Make sure PostgreSQL is running
- Check your database credentials in `server/.env`
- Verify the database exists

### "Port 5000 already in use"
- Change the `PORT` in `server/.env` to a different port (e.g., 5001)
- Update `VITE_API_URL` in `.env` to match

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

