import express from 'express';
import rateLimit from 'express-rate-limit';
import { generateContentForUser, getLatestContent, getContentHistory, generatePromptOnly, approveAndGenerateImage, updateContentCaption } from '../services/contentService.js';
import { analyzeBaseImage } from '../services/openaiService.js';
import { publishScheduledContent } from '../services/instagramService.js';
import { pool } from '../config/database.js';
import { verifyToken } from '../middleware/auth.js';

const router = express.Router();

// 10 requests per 20 minutes for expensive OpenAI endpoints
const expensiveEndpointLimiter = rateLimit({
  windowMs: 20 * 60 * 1000,
  max: 10,
  message: { error: 'Too many requests. Limit: 10 per 20 minutes. Try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Generate content for current user (legacy: prompt + image in one step)
router.post('/generate', expensiveEndpointLimiter, verifyToken, async (req, res) => {
  try {
    const result = await generateContentForUser(req.userId);
    res.json(result);
  } catch (error) {
    console.error('Error generating content:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Step 1: Generate prompt only (for user to review). Does not consume daily slot.
router.post('/generate-prompt', expensiveEndpointLimiter, verifyToken, async (req, res) => {
  try {
    const result = await generatePromptOnly(req.userId);
    res.json(result);
  } catch (error) {
    console.error('Error generating prompt:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Step 2: Approve prompt and generate image. Consumes daily slot.
router.post('/approve-and-generate-image', expensiveEndpointLimiter, verifyToken, async (req, res) => {
  try {
    const { prompt } = req.body;
    const result = await approveAndGenerateImage(req.userId, prompt);
    res.json(result);
  } catch (error) {
    console.error('Error approving and generating image:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get user settings (auto-posting toggle)
router.get('/settings', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT auto_schedule_enabled FROM users WHERE id = $1',
      [req.userId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    const enabled = result.rows[0].auto_schedule_enabled;
    res.json({ autoPosting: enabled !== false });
  } catch (error) {
    console.error('Error fetching settings:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update user settings (auto-posting toggle)
router.put('/settings', verifyToken, async (req, res) => {
  try {
    const { autoPosting } = req.body;
    if (typeof autoPosting !== 'boolean') {
      return res.status(400).json({ error: 'autoPosting (boolean) is required' });
    }
    await pool.query(
      'UPDATE users SET auto_schedule_enabled = $1 WHERE id = $2',
      [autoPosting, req.userId]
    );
    res.json({ success: true, autoPosting, message: autoPosting ? 'Auto-posting enabled' : 'Auto-posting paused' });
  } catch (error) {
    console.error('Error updating settings:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Post latest content to Instagram now (manual post)
router.post('/post-now', verifyToken, async (req, res) => {
  try {
    const content = await getLatestContent(req.userId);
    if (!content) {
      return res.status(400).json({ success: false, message: 'No content to post. Generate content first.' });
    }
    if (!content.image_url) {
      return res.status(400).json({ success: false, message: 'No image to post. Generate content first.' });
    }
    if (content.status === 'posted') {
      return res.status(400).json({ success: false, message: 'This content was already posted to Instagram.' });
    }
    const result = await publishScheduledContent(req.userId, content);
    if (!result.success) {
      return res.status(400).json({ success: false, message: result.message || 'Failed to post' });
    }
    res.json({ success: true, message: result.message || 'Posted to Instagram!' });
  } catch (error) {
    console.error('Error posting now:', error);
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

// Get content history for current user (paginated)
router.get('/history', verifyToken, async (req, res) => {
  try {
    const page = req.query.page ? parseInt(req.query.page, 10) : 1;
    const limit = req.query.limit ? parseInt(req.query.limit, 10) : 20;
    const { rows, total, hasMore } = await getContentHistory(req.userId, { page, limit });
    res.json({ history: rows, total, hasMore });
  } catch (error) {
    console.error('Error fetching content history:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update influencer description (must be before /:contentId/caption so "description" is not captured as contentId)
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

// Update caption and hashtags for a content item
router.put('/:contentId/caption', verifyToken, async (req, res) => {
  try {
    const contentId = parseInt(req.params.contentId, 10);
    if (isNaN(contentId)) {
      return res.status(400).json({ error: 'Invalid content ID' });
    }
    const { caption, hashtags } = req.body;
    const result = await updateContentCaption(req.userId, contentId, caption ?? '', hashtags ?? '');
    if (!result.success) {
      return res.status(404).json({ error: result.message });
    }
    res.json({ success: true, message: 'Caption updated' });
  } catch (error) {
    console.error('Error updating caption:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get user's influencer description
router.get('/description', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT influencer_description, first_image_generated, last_generated_date, base_image_description FROM users WHERE id = $1',
      [req.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const row = result.rows[0];
    res.json({
      description: row.influencer_description,
      firstImageGenerated: row.first_image_generated,
      lastGeneratedDate: row.last_generated_date,
      hasReferencePhoto: !!(row.base_image_description && row.base_image_description.trim()),
    });
  } catch (error) {
    console.error('Error fetching description:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Upload reference photo (optional for now; can be made compulsory when going live).
// Analyze with Vision, store base64 + description for use in prompt + image generation.
router.post('/upload-reference-photo', verifyToken, async (req, res) => {
  try {
    const { imageBase64 } = req.body;
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return res.status(400).json({ error: 'imageBase64 (base64 string) is required' });
    }
    const description = await analyzeBaseImage(imageBase64);
    await pool.query(
      'UPDATE users SET base_image = $1, base_image_description = $2 WHERE id = $3',
      [imageBase64.trim(), description, req.userId]
    );
    res.json({ success: true, message: 'Reference photo saved. Future images can use your style/photo.' });
  } catch (error) {
    console.error('Error uploading reference photo:', error);
    res.status(500).json({ error: error.message || 'Internal server error' });
  }
});

// Remove reference photo: clear base_image and base_image_description so no model receives them.
router.delete('/reference-photo', verifyToken, async (req, res) => {
  try {
    await pool.query(
      'UPDATE users SET base_image = NULL, base_image_description = NULL WHERE id = $1',
      [req.userId]
    );
    res.json({ success: true, message: 'Reference photo removed. Future generations will not use it.' });
  } catch (error) {
    console.error('Error removing reference photo:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Public image URL for Instagram Graph API (Meta fetches this URL). Secured by query param key=INSTAGRAM_IMAGE_SECRET.
router.get('/image/:contentId', async (req, res) => {
  try {
    const secret = process.env.INSTAGRAM_IMAGE_SECRET?.trim();
    if (secret && req.query.key !== secret) {
      return res.status(403).send('Forbidden');
    }
    const contentId = parseInt(req.params.contentId, 10);
    if (isNaN(contentId)) return res.status(400).send('Bad request');
    const result = await pool.query(
      'SELECT image_url, image_base64 FROM content_history WHERE id = $1',
      [contentId]
    );
    if (result.rows.length === 0) return res.status(404).send('Not found');
    const row = result.rows[0];
    let buffer;
    let mime = 'image/png';
    if (row.image_base64) {
      buffer = Buffer.from(row.image_base64, 'base64');
    } else if (row.image_url && row.image_url.startsWith('data:')) {
      const match = row.image_url.match(/^data:image\/(\w+);base64,(.+)$/);
      if (match) {
        mime = `image/${match[1] === 'jpeg' ? 'jpeg' : match[1]}`;
        buffer = Buffer.from(match[2], 'base64');
      } else {
        return res.status(500).send('Invalid image data');
      }
    } else {
      return res.status(404).send('No image');
    }
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buffer);
  } catch (error) {
    console.error('Error serving content image:', error);
    res.status(500).send('Error');
  }
});

export default router;

