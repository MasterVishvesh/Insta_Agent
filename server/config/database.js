import pg from 'pg';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const { Pool } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables
dotenv.config({ path: join(__dirname, '..', '..', '.env') });

// Create connection pool
const isProduction = process.env.NODE_ENV === 'production';
const isRender = !!process.env.RENDER;
const dbSslEnabled =
  ['true', '1', 'yes', 'on'].includes(String(process.env.DATABASE_SSL || '').trim().toLowerCase()) ||
  isProduction ||
  isRender;
const dbSslRejectUnauthorized = !['false', '0', 'no', 'off'].includes(
  String(process.env.DATABASE_SSL_REJECT_UNAUTHORIZED || '').trim().toLowerCase()
);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Render Postgres requires SSL/TLS. Keep local default as non-SSL unless enabled.
  ...(dbSslEnabled ? { ssl: { rejectUnauthorized: dbSslRejectUnauthorized } } : {}),
  // Optional: Add connection pool settings
  max: 20, // Maximum number of clients in the pool
  idleTimeoutMillis: 30000, // Close idle clients after 30 seconds
  connectionTimeoutMillis: 2000, // Return an error after 2 seconds if connection cannot be established
});

// Test connection
pool.on('connect', () => {
  console.log('✅ Connected to PostgreSQL database');
});

pool.on('error', (err) => {
  console.error('❌ Unexpected error on idle client', err);
  // Do not exit: allow process to keep running; connections will be recreated.
  // In production, a process manager can restart if needed.
});

/**
 * Initialize database - creates all tables, constraints, and indexes
 */
export const initializeDatabase = async () => {
  try {
    console.log('\n📊 Initializing database schema...\n');

    // Create users table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        full_name VARCHAR(255) NOT NULL,
        username VARCHAR(100) UNIQUE NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        influencer_description TEXT,
        base_image TEXT,
        base_image_description TEXT,
        first_image_generated BOOLEAN DEFAULT FALSE,
        last_generated_date DATE,
        status VARCHAR(50) DEFAULT 'active',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('✅ Users table created/verified');

    // Create content_history table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS content_history (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        date DATE NOT NULL,
        prompt TEXT,
        caption TEXT,
        hashtags TEXT,
        image_url TEXT,
        image_base64 TEXT,
        type VARCHAR(50) DEFAULT 'preview',
        status VARCHAR(50) DEFAULT 'pending',
        posted_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(user_id, date)
      );
    `);
    console.log('✅ Content history table created/verified');

    // Daily generation slots (for ALLOW_DAILY_GENERATIONS limit; survives restart — Task 12)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS daily_generation_slots (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        slot_date DATE NOT NULL,
        count INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (user_id, slot_date)
      );
    `);
    console.log('✅ daily_generation_slots table created/verified');

    // Add caption & hashtags columns if missing (existing DBs; works on PostgreSQL 11+)
    try {
      await pool.query(`
        DO $$
        BEGIN
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'content_history' AND column_name = 'caption') THEN
            ALTER TABLE content_history ADD COLUMN caption TEXT;
          END IF;
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'content_history' AND column_name = 'hashtags') THEN
            ALTER TABLE content_history ADD COLUMN hashtags TEXT;
          END IF;
        END $$;
      `);
    } catch (e) {
      // Ignore migration errors (e.g. permissions or already applied)
    }

    // Scheduler / posting columns on users
    try {
      await pool.query(`
        DO $$
        BEGIN
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'posting_hour') THEN
            ALTER TABLE users ADD COLUMN posting_hour INTEGER DEFAULT 10;
          END IF;
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'last_midnight_generation_date') THEN
            ALTER TABLE users ADD COLUMN last_midnight_generation_date DATE;
          END IF;
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'auto_schedule_enabled') THEN
            ALTER TABLE users ADD COLUMN auto_schedule_enabled BOOLEAN DEFAULT TRUE;
          END IF;
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'instagram_access_token') THEN
            ALTER TABLE users ADD COLUMN instagram_access_token TEXT;
          END IF;
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'instagram_user_id') THEN
            ALTER TABLE users ADD COLUMN instagram_user_id VARCHAR(100);
          END IF;
          IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'instagram_token_expired') THEN
            ALTER TABLE users ADD COLUMN instagram_token_expired BOOLEAN DEFAULT FALSE;
          END IF;
        END $$;
      `);
    } catch (e) {
      /* ignore */
    }

    // Create indexes for better performance
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
    `);
    console.log('✅ Index on users.email created/verified');

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
    `);
    console.log('✅ Index on users.username created/verified');

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);
    `);
    console.log('✅ Index on users.status created/verified');

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_content_history_user_id ON content_history(user_id);
    `);
    console.log('✅ Index on content_history.user_id created/verified');

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_content_history_date ON content_history(date);
    `);
    console.log('✅ Index on content_history.date created/verified');

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_content_history_user_date ON content_history(user_id, date);
    `);
    console.log('✅ Composite index on content_history(user_id, date) created/verified');

    // Verify tables exist
    const tablesCheck = await pool.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_name IN ('users', 'content_history');
    `);

    if (tablesCheck.rows.length === 2) {
      console.log('\n✅ Database tables initialized successfully');
      console.log(`   - Found ${tablesCheck.rows.length} tables: ${tablesCheck.rows.map(r => r.table_name).join(', ')}`);
    } else {
      throw new Error('Failed to verify all tables were created');
    }

    return true;
  } catch (error) {
    console.error('❌ Error initializing database:', error.message);
    console.error('Error details:', error);
    throw error;
  }
};

// Export pool for use in other modules
export { pool };
