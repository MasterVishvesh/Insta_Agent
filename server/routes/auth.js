import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../config/database.js';

const router = express.Router();

// Register/Sign Up
router.post('/signup', async (req, res) => {
  const startTime = Date.now();
  try {
    console.log(`\n[SIGNUP] Signup attempt started`);
    console.log(`[SIGNUP] Timestamp: ${new Date().toISOString()}`);
    
    const { fullName, username, email, password } = req.body;
    console.log(`[SIGNUP] Username: ${username}, Email: ${email ? email.substring(0, 3) + '***' : 'missing'}`);

    // Validation
    if (!fullName || !username || !email || !password) {
      console.log(`[SIGNUP] ❌ Validation failed: Missing required fields`);
      return res.status(400).json({ error: 'All fields are required' });
    }

    if (password.length < 6) {
      console.log(`[SIGNUP] ❌ Password too short: ${password.length} characters`);
      return res.status(400).json({ error: 'Password must be at least 6 characters long' });
    }

    // Test database connection
    console.log(`[SIGNUP] Testing database connection...`);
    try {
      await pool.query('SELECT 1');
      console.log(`[SIGNUP] ✅ Database connection OK`);
    } catch (dbError) {
      console.error(`[SIGNUP] ❌ Database connection failed:`, dbError.message);
      return res.status(500).json({ error: 'Database connection error' });
    }

    // Check if user already exists
    console.log(`[SIGNUP] Checking if email already exists...`);
    const emailCheck = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    if (emailCheck.rows.length > 0) {
      console.log(`[SIGNUP] ❌ Email already registered`);
      return res.status(400).json({ error: 'Email already registered' });
    }

    console.log(`[SIGNUP] Checking if username already exists...`);
    const usernameCheck = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
    if (usernameCheck.rows.length > 0) {
      console.log(`[SIGNUP] ❌ Username already taken`);
      return res.status(400).json({ error: 'Username already taken' });
    }

    // Hash password
    console.log(`[SIGNUP] Hashing password...`);
    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(password, saltRounds);
    console.log(`[SIGNUP] ✅ Password hashed`);

    // Insert user into database
    console.log(`[SIGNUP] Inserting user into database...`);
    const result = await pool.query(
      'INSERT INTO users (full_name, username, email, password_hash) VALUES ($1, $2, $3, $4) RETURNING id, full_name, username, email, created_at',
      [fullName, username, email, passwordHash]
    );

    const user = result.rows[0];
    console.log(`[SIGNUP] ✅ User created: ID ${user.id}`);

    // Generate JWT token
    console.log(`[SIGNUP] Generating JWT token...`);
    const token = jwt.sign(
      { userId: user.id, email: user.email },
      process.env.JWT_SECRET || 'your-secret-key-change-in-production',
      { expiresIn: '7d' }
    );
    console.log(`[SIGNUP] ✅ Token generated`);

    const duration = Date.now() - startTime;
    console.log(`[SIGNUP] ✅ Signup successful for user ${user.id} (${user.username})`);
    console.log(`[SIGNUP] Time taken: ${duration}ms\n`);

    res.status(201).json({
      message: 'Account created successfully',
      user: {
        id: user.id,
        fullName: user.full_name,
        username: user.username,
        email: user.email,
      },
      token,
    });
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`[SIGNUP] ❌ Error after ${duration}ms:`, error.message);
    console.error(`[SIGNUP] Error stack:`, error.stack);
    console.log(`\n`);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Login
router.post('/login', async (req, res) => {
  const startTime = Date.now();
  try {
    console.log(`\n[LOGIN] Login attempt started`);
    console.log(`[LOGIN] Timestamp: ${new Date().toISOString()}`);
    
    const { email, password } = req.body;
    console.log(`[LOGIN] Email: ${email ? email.substring(0, 3) + '***' : 'missing'}`);

    // Validation
    if (!email || !password) {
      console.log(`[LOGIN] ❌ Validation failed: Missing email or password`);
      return res.status(400).json({ error: 'Email and password are required' });
    }

    // Test database connection
    console.log(`[LOGIN] Testing database connection...`);
    try {
      await pool.query('SELECT 1');
      console.log(`[LOGIN] ✅ Database connection OK`);
    } catch (dbError) {
      console.error(`[LOGIN] ❌ Database connection failed:`, dbError.message);
      return res.status(500).json({ error: 'Database connection error' });
    }

    // Find user by email
    console.log(`[LOGIN] Searching for user with email: ${email}`);
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    console.log(`[LOGIN] Found ${result.rows.length} user(s) with this email`);

    if (result.rows.length === 0) {
      console.log(`[LOGIN] ❌ User not found`);
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = result.rows[0];
    console.log(`[LOGIN] User found: ID ${user.id}, Username: ${user.username}`);

    // Verify password
    console.log(`[LOGIN] Verifying password...`);
    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    console.log(`[LOGIN] Password valid: ${isValidPassword}`);

    if (!isValidPassword) {
      console.log(`[LOGIN] ❌ Invalid password`);
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Generate JWT token
    console.log(`[LOGIN] Generating JWT token...`);
    const token = jwt.sign(
      { userId: user.id, email: user.email },
      process.env.JWT_SECRET || 'your-secret-key-change-in-production',
      { expiresIn: '7d' }
    );
    console.log(`[LOGIN] ✅ Token generated successfully`);

    const duration = Date.now() - startTime;
    console.log(`[LOGIN] ✅ Login successful for user ${user.id} (${user.username})`);
    console.log(`[LOGIN] Time taken: ${duration}ms\n`);

    res.json({
      message: 'Login successful',
      user: {
        id: user.id,
        fullName: user.full_name,
        username: user.username,
        email: user.email,
      },
      token,
    });
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`[LOGIN] ❌ Error after ${duration}ms:`, error.message);
    console.error(`[LOGIN] Error stack:`, error.stack);
    console.log(`\n`);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Verify token (optional - for protected routes)
router.get('/verify', async (req, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];

    if (!token) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || 'your-secret-key-change-in-production'
    );

    const result = await pool.query('SELECT id, full_name, username, email FROM users WHERE id = $1', [
      decoded.userId,
    ]);

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'User not found' });
    }

    res.json({
      user: {
        id: result.rows[0].id,
        fullName: result.rows[0].full_name,
        username: result.rows[0].username,
        email: result.rows[0].email,
      },
    });
  } catch (error) {
    res.status(401).json({ error: 'Invalid token' });
  }
});

export default router;


