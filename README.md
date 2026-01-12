# Instagram Content Automation Dashboard

A modern React-based dashboard for automating Instagram content creation and posting with PostgreSQL database authentication.

## Features

- Instagram account connection and management
- Influencer description editor
- AI-powered image generation preview
- Caption and hashtag management
- Post scheduling and auto-posting
- Real-time content creation progress tracking
- **User authentication with PostgreSQL database**
- **Secure password hashing with bcrypt**
- **JWT token-based authentication**

## Prerequisites

- Node.js (v16 or higher)
- PostgreSQL (v12 or higher)
- npm or yarn

## Getting Started

### 1. Database Setup

First, create a PostgreSQL database:

```sql
CREATE DATABASE instagram_agent;
```

### 2. Backend Environment Variables

Create a `.env` file in the `server` directory:

```env
DB_USER=postgres
DB_HOST=localhost
DB_NAME=instagram_agent
DB_PASSWORD=your_postgres_password
DB_PORT=5432
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
PORT=5000
```

**Important:** Change the `JWT_SECRET` to a random secure string in production!

### 3. Frontend Environment Variables (Optional)

Create a `.env` file in the root directory:

```env
VITE_API_URL=http://localhost:5000/api
```

If not set, it defaults to `http://localhost:5000/api`.

### 4. Installation

```bash
npm install
```

This will install both frontend and backend dependencies.

### 5. Database Tables

The database tables will be created automatically when you start the backend server for the first time.

### 6. Running the Application

**Start the backend server:**
```bash
npm run server
```

Or for development with auto-reload:
```bash
npm run dev:server
```

The backend will run on `http://localhost:5000`

**Start the frontend (in a new terminal):**
```bash
npm run dev
```

The frontend will be available at `http://localhost:5173`

### 7. Build for Production

```bash
npm run build
```

## API Endpoints

### Authentication

- `POST /api/auth/signup` - Create a new user account
- `POST /api/auth/login` - Login with email and password
- `GET /api/auth/verify` - Verify JWT token (requires Authorization header)

### Health Check

- `GET /api/health` - Server health check
- `GET /api/test-db` - Test database connection

## Database Schema

The `users` table is automatically created with the following structure:

- `id` - Primary key (SERIAL)
- `full_name` - User's full name (VARCHAR)
- `username` - Unique username (VARCHAR, UNIQUE)
- `email` - Unique email (VARCHAR, UNIQUE)
- `password_hash` - Hashed password (VARCHAR)
- `created_at` - Account creation timestamp
- `updated_at` - Last update timestamp

## Security Features

- Passwords are hashed using bcrypt (10 salt rounds)
- JWT tokens for secure authentication
- Token expiration (7 days)
- Input validation on both frontend and backend
- SQL injection protection using parameterized queries

## Tech Stack

### Frontend
- React 18
- Vite
- Tailwind CSS
- React Icons

### Backend
- Express.js
- PostgreSQL (pg)
- bcryptjs (password hashing)
- jsonwebtoken (JWT authentication)
- CORS (Cross-Origin Resource Sharing)

## Troubleshooting

### Database Connection Issues

1. Ensure PostgreSQL is running
2. Check your database credentials in `server/.env`
3. Verify the database exists: `psql -U postgres -l`
4. Test connection: Visit `http://localhost:5000/api/test-db`

### Port Already in Use

If port 5000 is already in use, change the `PORT` in `server/.env`

### CORS Errors

Make sure the frontend URL matches the CORS configuration in the backend (currently allows all origins for development)


