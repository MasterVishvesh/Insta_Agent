import express from 'express';
import { generateContentForUser, getLatestContent, getContentHistory } from '../services/contentService.js';
import { pool } from '../config/database.js';
import { analyzeBaseImage } from '../services/openaiService.js';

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
      'SELECT influencer_description, base_image_description, base_image, first_image_generated, last_generated_date FROM users WHERE id = $1',
      [req.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      description: result.rows[0].influencer_description,
      baseImageDescription: result.rows[0].base_image_description,
      baseImage: result.rows[0].base_image,
      firstImageGenerated: result.rows[0].first_image_generated,
      lastGeneratedDate: result.rows[0].last_generated_date,
    });
  } catch (error) {
    console.error('Error fetching description:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update base image description
router.put('/base-image-description', verifyToken, async (req, res) => {
  try {
    const { baseImageDescription } = req.body;

    if (!baseImageDescription || baseImageDescription.trim().length === 0) {
      return res.status(400).json({ error: 'Base image description is required' });
    }

    if (baseImageDescription.length > 2000) {
      return res.status(400).json({ error: 'Base image description must be 2000 characters or less' });
    }

    await pool.query('UPDATE users SET base_image_description = $1 WHERE id = $2', [
      baseImageDescription.trim(),
      req.userId,
    ]);

    res.json({ success: true, message: 'Base image description updated successfully' });
  } catch (error) {
    console.error('Error updating base image description:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get base image description
router.get('/base-image-description', verifyToken, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT base_image_description, base_image FROM users WHERE id = $1',
      [req.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      baseImageDescription: result.rows[0].base_image_description,
      baseImage: result.rows[0].base_image,
    });
  } catch (error) {
    console.error('Error fetching base image description:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Upload base image
router.post('/base-image', verifyToken, async (req, res) => {
  try {
    const { imageBase64, autoGenerateDescription } = req.body;

    if (!imageBase64 || imageBase64.trim().length === 0) {
      return res.status(400).json({ error: 'Image is required' });
    }

    // Log payload size for debugging
    const payloadSize = JSON.stringify(req.body).length;
    const sizeMB = (payloadSize / 1024 / 1024).toFixed(2);
    console.log(`[BASE IMAGE UPLOAD] Payload size: ${sizeMB}MB`);

    // Remove data URL prefix if present (e.g., "data:image/jpeg;base64,")
    const base64Data = imageBase64.includes(',') 
      ? imageBase64.split(',')[1] 
      : imageBase64;

    let description = null;

    // Auto-generate description using OpenAI Vision if requested
    // ALWAYS regenerate description when a new image is uploaded to ensure it matches the new image
    if (autoGenerateDescription) {
      try {
        console.log('\n' + '='.repeat(80));
        console.log('[BASE IMAGE UPLOAD] Generating NEW description from uploaded image...');
        console.log('='.repeat(80));
        description = await analyzeBaseImage(base64Data);
        console.log('\n' + '='.repeat(80));
        console.log('[BASE IMAGE UPLOAD] ✅ NEW DESCRIPTION GENERATED SUCCESSFULLY');
        console.log('='.repeat(80));
        console.log('\n📝 BASE IMAGE DESCRIPTION:');
        console.log('─'.repeat(80));
        console.log(description);
        console.log('─'.repeat(80));
        console.log(`\nDescription Length: ${description.length} characters`);
        console.log('='.repeat(80) + '\n');
      } catch (error) {
        console.error('\n' + '='.repeat(80));
        console.error('[BASE IMAGE UPLOAD] ❌ Error generating description:', error.message);
        console.error('='.repeat(80) + '\n');
        // Clear old description if new one fails to generate
        description = null;
      }
    }

    // Always update both image and description together
    // If description generation failed, set it to empty string to clear old description
    console.log(`\n${'='.repeat(80)}`);
    console.log(`[BASE IMAGE UPLOAD] Updating database with NEW image...`);
    console.log(`[BASE IMAGE UPLOAD] Image size: ${(base64Data.length / 1024).toFixed(2)} KB (base64)`);
    console.log(`[BASE IMAGE UPLOAD] Image preview (first 100 chars): ${base64Data.substring(0, 100)}...`);
    
    // Update the image and also update the updated_at timestamp to track when image was changed
    await pool.query(
      'UPDATE users SET base_image = $1, base_image_description = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3',
      [base64Data, description || '', req.userId]
    );
    
    // Verify the update was successful
    const verifyResult = await pool.query(
      'SELECT base_image FROM users WHERE id = $1',
      [req.userId]
    );
    
    if (verifyResult.rows.length > 0) {
      const savedImage = verifyResult.rows[0].base_image;
      const isUpdated = savedImage && savedImage.substring(0, 100) === base64Data.substring(0, 100);
      
      console.log(`[BASE IMAGE UPLOAD] ✅ DATABASE UPDATED AND VERIFIED`);
      console.log(`${'='.repeat(80)}`);
      console.log(`   - Image: ✅ Saved (${(savedImage?.length || 0 / 1024).toFixed(2)} KB)`);
      console.log(`   - Image Updated: ${isUpdated ? '✅ YES - New image confirmed' : '⚠️  Verification failed'}`);
      console.log(`   - Description: ${description ? '✅ Saved' : '❌ Not generated'}`);
      if (description) {
        console.log(`\n📋 FINAL BASE IMAGE DESCRIPTION (Saved to Database):`);
        console.log(`─`.repeat(80));
        console.log(description);
        console.log(`─`.repeat(80));
      }
      console.log(`${'='.repeat(80)}\n`);
    } else {
      console.error(`[BASE IMAGE UPLOAD] ❌ Failed to verify database update`);
    }

    res.json({ 
      success: true, 
      message: 'Base image uploaded successfully',
      descriptionGenerated: !!description,
      description: description
    });
  } catch (error) {
    console.error('Error uploading base image:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;

