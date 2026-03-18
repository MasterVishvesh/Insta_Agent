/**
 * One-time script: creates the instagram_agent database if it doesn't exist.
 * Connects to the default "postgres" database (which always exists) to run CREATE DATABASE.
 * Uses DATABASE_URL from .env but with database name set to "postgres".
 */
import pg from 'pg';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const { Client } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config({ path: join(__dirname, '..', '.env') });

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('❌ DATABASE_URL is not set in .env');
  process.exit(1);
}

// Connect to default "postgres" database to create our database
const defaultUrl = url.replace(/\/[^/]*$/, '/postgres');

async function createDatabase() {
  const client = new Client({ connectionString: defaultUrl });
  try {
    await client.connect();
    await client.query('CREATE DATABASE instagram_agent');
    console.log('✅ Database "instagram_agent" created successfully.');
  } catch (err) {
    if (err.code === '42P04') {
      console.log('✅ Database "instagram_agent" already exists.');
    } else {
      console.error('❌ Error creating database:', err.message);
      process.exit(1);
    }
  } finally {
    await client.end();
  }
}

createDatabase();
