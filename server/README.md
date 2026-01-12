# Backend Server Setup

## Prerequisites
- PostgreSQL installed and running
- Node.js installed

## Database Setup

1. Create a PostgreSQL database:
```sql
CREATE DATABASE instagram_agent;
```

2. The database tables will be created automatically when the server starts.

## Environment Variables

Create a `.env` file in the `server` directory with the following variables:

```
DATABASE_URL=postgresql://postgres:Admin@localhost:5432/instagram_agent
PORT=5000
```

Or use individual database parameters:
```
DB_USER=postgres
DB_HOST=localhost
DB_NAME=instagram_agent
DB_PASSWORD=your_postgres_password
DB_PORT=5432
PORT=5000
```

## Running the Server

```bash
npm run server
```

Or for development with auto-reload:
```bash
npm run dev:server
```

The server will run on `http://localhost:5000`

## API Endpoints

### POST /api/auth/signup
Create a new user account.

Request body:
```json
{
  "fullName": "John Doe",
  "username": "johndoe",
  "email": "john@example.com",
  "password": "password123"
}
```

### POST /api/auth/login
Login with email and password.

Request body:
```json
{
  "email": "john@example.com",
  "password": "password123"
}
```

### GET /api/auth/verify
Verify JWT token (requires Authorization header with Bearer token).

### GET /api/health
Health check endpoint.

### GET /api/test-db
Test database connection.

