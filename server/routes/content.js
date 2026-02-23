import express from 'express';
import { generateContentForUser, getLatestContent, getContentHistory } from '../services/contentService.js';
import { pool } from '../config/database.js';

const router = express.Router();

import jwt from 'jsonwebtoken';

// Middleware to verify JWT token
const verifyToken = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];

    if (!token) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || 'your-secret-key-change-in-production'
    );

    req.userId = decoded.userId;
    next();
  } catch (error) {
    res.status(401).json({ error: 'Invalid token' });
  }
};

// Generate content for current user
router.post('/generate', verifyToken, async (req, res) => {
  try {
    const result = await generateContentForUser(req.userId);
    res.json(result);
  } catch (error) {
    console.error('Error generating content:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get latest content for current user
router.get('/latest', verifyToken, async (req, res) => {
  try {
    const content = await getLatestContent(req.userId);
    if (!content) {
      return res.json({ content: null, message: 'No content generated yet' });
    }
    res.json({ content });
  } catch (error) {
    console.error('Error fetching latest content:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get content history for current user
router.get('/history', verifyToken, async (req, res) => {
  try {
    const history = await getContentHistory(req.userId);
    res.json({ history });
  } catch (error) {
    console.error('Error fetching content history:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update influencer description
router.put('/description', verifyToken, async (req, res) => {
  try {
    const { description } = req.body;

    if (!description || description.trim().length === 0) {
      return res.status(400).json({ error: 'Description is required' });
    }

    if (description.length > 500) {
      return res.status(400).json({ error: 'Description must be 500 characters or less' });
    }

    await pool.query('UPDATE users SET influencer_description = $1 WHERE id = $2', [
      description.trim(),
      req.userId,
    ]);

    res.json({ success: true, message: 'Description updated successfully' });
  } catch (error) {
    console.error('Error updating description:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get user's influencer description
router.get('/description', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT influencer_description, first_image_generated, last_generated_date FROM users WHERE id = $1',
      [req.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      description: result.rows[0].influencer_description,
      firstImageGenerated: result.rows[0].first_image_generated,
      lastGeneratedDate: result.rows[0].last_generated_date,
    });
  } catch (error) {
    console.error('Error fetching description:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;

