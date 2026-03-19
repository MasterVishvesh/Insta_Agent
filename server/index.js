import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import authRoutes from './routes/auth.js';
import contentRoutes from './routes/content.js';
import instagramRoutes from './routes/instagram.js';
import { pool, initializeDatabase } from './config/database.js';
import { startScheduler } from './services/schedulerService.js';
import { checkOpenAIHealth } from './services/openaiService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env file from root directory
dotenv.config({ path: join(__dirname, '..', '.env') });

if (!process.env.JWT_SECRET?.trim()) {
  throw new Error(
    'FATAL: JWT_SECRET environment variable is required and must be non-empty. Set it in .env (e.g. JWT_SECRET=your-secure-random-string).'
  );
}

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware — explicit body size limit to prevent large payload abuse (e.g. 50MB base64 images)
const bodyLimit = process.env.BODY_SIZE_LIMIT || '10mb';
app.use(cors());
app.use(express.json({ limit: bodyLimit }));
app.use(express.urlencoded({ extended: true, limit: bodyLimit }));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/content', contentRoutes);
app.use('/api/instagram', instagramRoutes);

// Health check (includes database and OpenAI)
app.get('/api/health', async (req, res) => {
  const result = { status: 'OK', message: 'Server is running' };
  try {
    await pool.query('SELECT 1');
    result.database = 'ok';
  } catch (err) {
    result.database = 'error';
    result.databaseError = err.message;
  }
  const openaiHealth = await checkOpenAIHealth();
  result.openai = openaiHealth.ok ? 'ok' : 'error';
  if (!openaiHealth.ok) result.openaiError = openaiHealth.error;
  res.json(result);
});

// Test database connection
app.get('/api/test-db', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW()');
    res.json({ status: 'OK', message: 'Database connected', time: result.rows[0].now });
  } catch (error) {
    res.status(500).json({ status: 'ERROR', message: error.message });
  }
});

// Initialize database and start server
initializeDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
      console.log('Starting content generation scheduler...');
      // Start the daily scheduler
      startScheduler();
    });
  })
  .catch((error) => {
    console.error('Failed to initialize database:', error);
    process.exit(1);
  });

