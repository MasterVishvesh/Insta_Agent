# Instagram Content Automation Dashboard

A modern React-based dashboard for automating Instagram content creation and posting with AI-powered content generation, PostgreSQL database authentication, and intelligent daily scheduling.

## Features

### Core Functionality
- **AI-Powered Content Generation** - Uses OpenAI GPT-5.2 for creative prompt generation and GPT-Image-1.5 for high-quality image creation
- **Intelligent Daily Scheduling** - Automatic daily content generation for all active users
- **Influencer Description Management** - Define your content niche and style
- **Content History Tracking** - View all generated content with prompts and images
- **Preview Generation** - First-time preview before daily posting begins
- **Real-time Progress Tracking** - Visual feedback during content generation

### Authentication & Security
- **User authentication with PostgreSQL database**
- **Secure password hashing with bcrypt** (10 salt rounds)
- **JWT token-based authentication** (7-day expiration)
- **Protected API routes** with token verification

### Architecture
- **3-Brain System**: Memory (Database) → Time (Scheduler) → Reasoning (LLM)
- **System decides WHEN, LLM decides WHAT** - Intelligent separation of timing and content logic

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

Create a `.env` file in the root directory (or `server` directory):

```env
# Database Configuration
DATABASE_URL=postgresql://postgres:your_password@localhost:5432/instagram_agent
# OR use individual variables:
# DB_USER=postgres
# DB_HOST=localhost
# DB_NAME=instagram_agent
# DB_PASSWORD=your_postgres_password
# DB_PORT=5432

# Server Configuration
PORT=5000

# Authentication
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production

# OpenAI API (Required for content generation)
OPENAI_API_KEY=sk-proj-your-openai-api-key-here
```

**Important:** 
- Change the `JWT_SECRET` to a random secure string in production!
- Get your OpenAI API key from [OpenAI Platform](https://platform.openai.com/api-keys)
- The `DATABASE_URL` format is: `postgresql://username:password@host:port/database_name`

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
  - Body: `{ fullName, username, email, password }`
  - Returns: `{ message, user, token }`

- `POST /api/auth/login` - Login with email and password
  - Body: `{ email, password }`
  - Returns: `{ message, user, token }`

- `GET /api/auth/verify` - Verify JWT token (requires Authorization header)
  - Headers: `Authorization: Bearer <token>`
  - Returns: `{ user }`

### Content Management

- `POST /api/content/generate` - Generate new content for authenticated user
  - Headers: `Authorization: Bearer <token>`
  - Returns: `{ success, type, prompt, imageUrl, message }`
  - Automatically checks if generation is needed (new day or first time)

- `GET /api/content/latest` - Get latest generated content for authenticated user
  - Headers: `Authorization: Bearer <token>`
  - Returns: `{ content }` or `{ content: null, message }`

- `GET /api/content/history` - Get all content history for authenticated user
  - Headers: `Authorization: Bearer <token>`
  - Returns: `{ history: [...] }`

- `PUT /api/content/description` - Update influencer description
  - Headers: `Authorization: Bearer <token>`
  - Body: `{ description }` (max 500 characters)
  - Returns: `{ success, message }`

- `GET /api/content/description` - Get user's influencer description and generation status
  - Headers: `Authorization: Bearer <token>`
  - Returns: `{ description, firstImageGenerated, lastGeneratedDate }`

### Health Check

- `GET /api/health` - Server health check
- `GET /api/test-db` - Test database connection

## Database Schema

The database tables are automatically created when you start the backend server. The schema includes:

### `users` Table
- `id` - Primary key (SERIAL)
- `full_name` - User's full name (VARCHAR)
- `username` - Unique username (VARCHAR, UNIQUE)
- `email` - Unique email (VARCHAR, UNIQUE)
- `password_hash` - Hashed password (VARCHAR)
- `influencer_description` - Content niche/description (TEXT)
- `base_image` - Base image reference (TEXT, optional)
- `base_image_description` - Visual description of base image (TEXT, optional)
- `first_image_generated` - Flag for first preview generation (BOOLEAN, DEFAULT FALSE)
- `last_generated_date` - Date of last content generation (DATE)
- `status` - User status (VARCHAR, DEFAULT 'active')
- `created_at` - Account creation timestamp
- `updated_at` - Last update timestamp

### `content_history` Table
- `id` - Primary key (SERIAL)
- `user_id` - Foreign key to users table (INTEGER, REFERENCES users(id) ON DELETE CASCADE)
- `date` - Content generation date (DATE, UNIQUE per user)
- `prompt` - AI-generated image prompt (TEXT)
- `image_url` - Generated image URL from OpenAI (TEXT)
- `image_base64` - Base64 encoded image for storage (TEXT)
- `type` - Content type: 'preview' or 'post' (VARCHAR, DEFAULT 'preview')
- `status` - Content status: 'pending' or 'posted' (VARCHAR, DEFAULT 'pending')
- `posted_at` - Timestamp when content was posted (TIMESTAMP, nullable)
- `created_at` - Content creation timestamp

### Indexes
- Index on `users.email` for fast login lookups
- Index on `users.username` for username validation
- Index on `users.status` for active user queries
- Index on `content_history.user_id` for user content queries
- Index on `content_history.date` for date-based queries
- Composite index on `content_history(user_id, date)` for efficient daily content checks

## Content Generation System

### Architecture: 3-Brain System

The application uses an intelligent 3-brain architecture:

1. **Memory (Database)** - Remembers last action, stores content history
2. **Time (Scheduler Logic)** - Decides when to generate new content
3. **Reasoning (LLM)** - Decides what to create

**Key Principle:** System decides WHEN, LLM decides WHAT

### Content Generation Flow

#### First Time (Day 0) - Preview Generation
```
1. User logs in and sets influencer description
2. User saves description → triggers preview generation
3. System generates:
   - Creative prompt using GPT-5.2 (considers description, date, past prompts)
   - High-quality image using GPT-Image-1.5 (1024x1024)
4. Content saved with type: 'preview', status: 'preview'
5. Sets first_image_generated = true
6. User can view preview but content is NOT posted
```

#### Daily Automatic Generation (Day 1+)
```
1. Scheduler runs automatically every 24 hours
2. For each active user with description:
   - Checks: today > last_generated_date?
   - If yes:
     * Generates new prompt (avoids repetition using past prompts)
     * Generates new image
     * Saves to content_history with type: 'post', status: 'pending'
     * Updates last_generated_date
3. Content ready for auto-posting (when Instagram API integrated)
```

### Intelligent Prompt Generation

The system uses OpenAI GPT-5.2 to generate creative, unique prompts daily:

- **Considers**: Influencer description, today's date, current events, past prompts
- **Avoids**: Repetition by analyzing last 5 prompts
- **Optimized**: For news/informational content with professional design elements
- **Instagram-friendly**: Engaging, shareable, visually appealing

### Daily Scheduler

- **Automatic**: Runs on server start + every 24 hours
- **Efficient**: Only processes active users with descriptions
- **Smart**: Skips users who already have content for today
- **Logging**: Comprehensive logs for monitoring and debugging

### Manual Generation

Users can also manually trigger content generation:
- Click "Regenerate Image" button in dashboard
- System checks if generation is needed (respects daily limit)
- Shows real-time progress during generation

## Security Features

- Passwords are hashed using bcrypt (10 salt rounds)
- JWT tokens for secure authentication
- Token expiration (7 days)
- Input validation on both frontend and backend
- SQL injection protection using parameterized queries
- Protected content routes (user can only access their own content)

## Tech Stack

### Frontend
- **React 18** - Modern UI library
- **Vite** - Fast build tool and dev server
- **Tailwind CSS** - Utility-first CSS framework
- **React Icons** - Icon library

### Backend
- **Express.js** - Web application framework
- **PostgreSQL (pg)** - Relational database with connection pooling
- **bcryptjs** - Password hashing (10 salt rounds)
- **jsonwebtoken** - JWT authentication
- **CORS** - Cross-Origin Resource Sharing
- **dotenv** - Environment variable management

### AI & Content Generation
- **OpenAI API** - AI-powered content generation
  - **GPT-5.2** - Creative prompt generation
  - **GPT-Image-1.5** - High-quality image generation (1024x1024)
  - **GPT-4o** - Image analysis (optional, for base image analysis)

## Usage Guide

### Getting Started Workflow

1. **Sign Up / Login**
   - Create an account or login with existing credentials
   - You'll receive a JWT token for authenticated requests

2. **Set Influencer Description**
   - Navigate to "Influencer Description" section
   - Click "Edit" and enter your content niche/description (max 500 characters)
   - Example: "Fitness influencer focused on home workouts and healthy vegetarian recipes. Shares daily motivation, workout routines, and meal prep tips."
   - Click "Save Changes"
   - **First save automatically triggers preview generation**

3. **View Generated Content**
   - Preview image appears in "Daily Content Creation" section
   - View the generated prompt and image
   - Can regenerate manually if needed

4. **Automatic Daily Generation**
   - Scheduler runs automatically every 24 hours
   - New content generated for all active users
   - Content saved with status: 'pending' (ready for posting)

5. **Content History**
   - View all past generated content via API
   - Each entry includes: date, prompt, image, type, status

### Content Generation Logic

- **First Generation**: Creates preview only (type: 'preview')
- **Daily Generation**: Creates post content (type: 'post')
- **Smart Skipping**: Won't generate if content already exists for today
- **Context Awareness**: Uses past prompts to avoid repetition

### Dashboard Features

- **Influencer Description Editor**: Define your content niche
- **Image Preview**: View generated images with regeneration option
- **Progress Tracking**: Real-time progress bar during generation
- **Content Management**: Edit captions and hashtags (UI ready, backend integration pending)

## Troubleshooting

### Database Connection Issues

1. Ensure PostgreSQL is running
2. Check your database credentials in `.env` file
3. Verify the database exists: `psql -U postgres -l`
4. Test connection: Visit `http://localhost:5000/api/test-db`
5. Check `DATABASE_URL` format: `postgresql://username:password@host:port/database_name`

### OpenAI API Issues

1. **Missing API Key**
   - Error: "OPENAI_API_KEY environment variable is missing"
   - Solution: Add `OPENAI_API_KEY=sk-proj-...` to your `.env` file
   - Get your key from [OpenAI Platform](https://platform.openai.com/api-keys)

2. **API Key Invalid**
   - Error: "Invalid API key" or authentication errors
   - Solution: Verify your API key is correct and has sufficient credits

3. **Model Not Found**
   - Error: "Model not found" or "Invalid model"
   - Solution: The system will automatically try alternative model names
   - Check OpenAI API documentation for available models

4. **Rate Limiting**
   - Error: "Rate limit exceeded"
   - Solution: Wait before retrying or upgrade your OpenAI plan

### Content Generation Issues

1. **"Influencer description not set"**
   - Solution: Set your influencer description first in the dashboard

2. **"Content already generated for today"**
   - This is expected behavior - system prevents duplicate daily generation
   - Wait until next day or manually check database

3. **Image Generation Fails**
   - Check OpenAI API key and credits
   - Check server logs for detailed error messages
   - Verify internet connection for image download

### Port Already in Use

If port 5000 is already in use:
- Change the `PORT` in `.env` to a different port (e.g., 5001)
- Update `VITE_API_URL` in frontend `.env` to match

### CORS Errors

Make sure the frontend URL matches the CORS configuration in the backend (currently allows all origins for development)

### Scheduler Not Running

1. Check server logs for scheduler initialization messages
2. Verify scheduler started: Look for `[SCHEDULER] Initializing content generation scheduler`
3. Scheduler runs on server start + every 24 hours
4. Check that server is running continuously (not just for testing)

### Frontend Not Loading Content

1. Check browser console for errors
2. Verify backend is running on correct port
3. Check `VITE_API_URL` in frontend `.env`
4. Verify JWT token is stored in localStorage
5. Check network tab for API request failures

## Development Notes

### Project Structure

```
instagram_agent/
├── server/
│   ├── config/
│   │   └── database.js          # Database connection & initialization
│   ├── routes/
│   │   ├── auth.js            # Authentication routes
│   │   └── content.js         # Content management routes
│   ├── services/
│   │   ├── contentService.js  # Content generation orchestration
│   │   ├── openaiService.js   # OpenAI API integration
│   │   └── schedulerService.js # Daily scheduler logic
│   └── index.js               # Express server setup
├── src/
│   ├── components/
│   │   ├── Dashboard.jsx      # Main dashboard component
│   │   ├── Login.jsx          # Login component
│   │   └── SignUp.jsx         # Sign up component
│   ├── context/
│   │   ├── AuthContext.jsx    # Authentication context
│   │   └── ThemeContext.jsx   # Theme context
│   ├── utils/
│   │   └── api.js             # API client utilities
│   └── App.jsx                # Main app component
└── .env                       # Environment variables
```

### Key Implementation Details

- **Database Connection Pooling**: Uses pg Pool for efficient database connections
- **Automatic Schema Creation**: Database tables created automatically on first run
- **JWT Middleware**: Token verification on protected routes
- **Error Handling**: Comprehensive error handling with detailed logging
- **Progress Tracking**: Real-time progress updates during content generation
- **Image Storage**: Stores both URL and base64 for redundancy

### Logging

The application includes comprehensive logging:
- `[SIGNUP]` / `[LOGIN]` - Authentication events
- `[CONTENT GENERATION]` - Content generation process
- `[PROMPT GENERATION]` - AI prompt generation
- `[IMAGE GENERATION]` - Image creation process
- `[SCHEDULER]` - Daily scheduler operations

## Future Enhancements

### Planned Features

1. **Instagram API Integration**
   - Auto-post generated content to Instagram
   - Update `markContentAsPosted()` function
   - Handle Instagram authentication

2. **AI Caption Generation**
   - Use LLM to generate captions based on image and description
   - Context-aware caption creation

3. **Hashtag Generation**
   - Auto-generate relevant hashtags
   - Based on content and niche

4. **Advanced Scheduling**
   - User-defined posting times
   - Timezone support
   - Multiple posts per day option

5. **Analytics Dashboard**
   - Track post performance
   - Engagement metrics
   - Content performance analysis

6. **Content Variations**
   - Generate multiple image options
   - A/B testing capabilities
   - Style variations

## Contributing

This is a private project. For questions or issues, please contact the development team.

## License

Private project - All rights reserved.


