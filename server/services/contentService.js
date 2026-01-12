import { pool } from '../config/database.js';
import { generateImagePrompt, generateImage, downloadImageAsBase64 } from './openaiService.js';

/**
 * Check if user needs new content today
 * This is the TIME LOGIC - system decides when to act
 */
export const shouldGenerateNewContent = async (userId) => {
  try {
    const result = await pool.query(
      'SELECT last_generated_date, first_image_generated FROM users WHERE id = $1',
      [userId]
    );

    if (result.rows.length === 0) {
      return { shouldGenerate: false, reason: 'User not found' };
    }

    const user = result.rows[0];
    const today = new Date().toISOString().split('T')[0];
    const lastDate = user.last_generated_date
      ? new Date(user.last_generated_date).toISOString().split('T')[0]
      : null;

    // First time - generate preview only
    if (!user.first_image_generated) {
      return { shouldGenerate: true, type: 'preview', reason: 'First image generation' };
    }

    // Check if new day
    if (!lastDate || today > lastDate) {
      return { shouldGenerate: true, type: 'post', reason: 'New day detected' };
    }

    return { shouldGenerate: false, reason: 'Content already generated for today' };
  } catch (error) {
    console.error('Error checking content generation:', error);
    throw error;
  }
};

/**
 * Get past prompts for context (to avoid repetition)
 */
const getPastPrompts = async (userId, limit = 5) => {
  try {
    const result = await pool.query(
      'SELECT prompt FROM content_history WHERE user_id = $1 ORDER BY date DESC LIMIT $2',
      [userId, limit]
    );
    return result.rows.map((row) => row.prompt);
  } catch (error) {
    console.error('Error fetching past prompts:', error);
    return [];
  }
};

/**
 * Generate content for a user
 * This is the MAIN ORCHESTRATION function
 */
export const generateContentForUser = async (userId) => {
  const startTime = Date.now();
  const timestamp = new Date().toISOString();
  
  try {
    console.log(`\n${'='.repeat(60)}`);
    console.log(`[CONTENT GENERATION] Starting content generation for user ${userId}`);
    console.log(`[CONTENT GENERATION] Timestamp: ${timestamp}`);
    console.log(`${'='.repeat(60)}`);
    
    // Check if generation is needed
    console.log(`[CONTENT GENERATION] Checking if generation is needed...`);
    const checkResult = await shouldGenerateNewContent(userId);
    console.log(`[CONTENT GENERATION] Check result:`, checkResult);
    
    if (!checkResult.shouldGenerate) {
      console.log(`[CONTENT GENERATION] ⏭️  Skipping - ${checkResult.reason}`);
      return { success: false, message: checkResult.reason };
    }

    // Get user info - Always fetch fresh data from database to ensure we have the latest image
    console.log(`[CONTENT GENERATION] Fetching user information...`);
    console.log(`[CONTENT GENERATION] ⚠️  Fetching LATEST data from database (including most recent base_image)...`);
    const userResult = await pool.query(
      'SELECT influencer_description, base_image, updated_at FROM users WHERE id = $1',
      [userId]
    );

    if (userResult.rows.length === 0) {
      console.log(`[CONTENT GENERATION] ❌ User not found`);
      return { success: false, message: 'User not found' };
    }

    const user = userResult.rows[0];
    console.log(`[CONTENT GENERATION] Database record last updated: ${user.updated_at || 'N/A'}`);
    if (!user.influencer_description) {
      console.log(`[CONTENT GENERATION] ❌ Influencer description not set`);
      return { success: false, message: 'Influencer description not set' };
    }

    console.log(`[CONTENT GENERATION] ✅ User found`);
    console.log(`[CONTENT GENERATION] Description preview: "${user.influencer_description.substring(0, 100)}${user.influencer_description.length > 100 ? '...' : ''}"`);
    
    if (user.base_image) {
      console.log(`\n${'='.repeat(80)}`);
      console.log(`[CONTENT GENERATION] 📸 BASE IMAGE DETECTED`);
      console.log(`${'='.repeat(80)}`);
      console.log(`[CONTENT GENERATION] Base64 image available - will be sent to ChatGPT 5.2 for analysis`);
      console.log(`[CONTENT GENERATION] Base image size: ${(user.base_image.length / 1024).toFixed(2)} KB (base64)`);
      console.log(`[CONTENT GENERATION] Base image preview (first 100 chars): ${user.base_image.substring(0, 100)}...`);
      console.log(`[CONTENT GENERATION] Base image preview (last 100 chars): ...${user.base_image.substring(user.base_image.length - 100)}`);
      console.log(`[CONTENT GENERATION] ⚠️  IMPORTANT: This is the CURRENT/LATEST image from database`);
      console.log(`[CONTENT GENERATION] ⚠️  If you uploaded a new image, this should be the NEW one, not the old one`);
      console.log(`[CONTENT GENERATION] ⚠️  Database last updated: ${user.updated_at || 'N/A'}`);
      console.log(`${'='.repeat(80)}\n`);
    } else {
      console.log(`[CONTENT GENERATION] ⚠️  No base image - images will be generated without person reference`);
    }

    const today = new Date().toISOString().split('T')[0];
    const todayFormatted = new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    console.log(`[CONTENT GENERATION] Today's date: ${today} (${todayFormatted})`);
    console.log(`[CONTENT GENERATION] Content type: ${checkResult.type}`);

    // Get past prompts for context
    console.log(`[CONTENT GENERATION] Fetching past prompts for context...`);
    const pastPrompts = await getPastPrompts(userId);
    console.log(`[CONTENT GENERATION] Found ${pastPrompts.length} past prompts`);

    // Generate prompt using LLM with base64 image and influencer description
    const prompt = await generateImagePrompt(
      user.influencer_description,
      todayFormatted,
      pastPrompts,
      user.base_image || null  // Send base64 image directly instead of description
    );

    // Generate image
    const imageUrl = await generateImage(prompt);
    const imageBase64 = await downloadImageAsBase64(imageUrl);

    // Save to database
    const contentType = checkResult.type || 'preview';
    const status = contentType === 'preview' ? 'preview' : 'pending';

    console.log(`[CONTENT GENERATION] Saving content to database...`);
    console.log(`[CONTENT GENERATION] Type: ${contentType}, Status: ${status}`);
    
    await pool.query(
      `INSERT INTO content_history (user_id, date, prompt, image_url, image_base64, type, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (user_id, date) 
       DO UPDATE SET prompt = $3, image_url = $4, image_base64 = $5, type = $6, status = $7`,
      [userId, today, prompt, imageUrl, imageBase64, contentType, status]
    );
    console.log(`[CONTENT GENERATION] ✅ Content saved to database`);

    // Update user record
    if (checkResult.type === 'preview') {
      console.log(`[CONTENT GENERATION] Updating user: first_image_generated = TRUE`);
      await pool.query(
        'UPDATE users SET first_image_generated = TRUE, last_generated_date = $1 WHERE id = $2',
        [today, userId]
      );
    } else {
      console.log(`[CONTENT GENERATION] Updating user: last_generated_date = ${today}`);
      await pool.query(
        'UPDATE users SET last_generated_date = $1 WHERE id = $2',
        [today, userId]
      );
    }

    const duration = Date.now() - startTime;
    const message = contentType === 'preview' ? 'Preview image generated' : 'Content generated for posting';
    
    console.log(`[CONTENT GENERATION] ✅ ${message}`);
    console.log(`[CONTENT GENERATION] Total time: ${duration}ms`);
    console.log(`${'='.repeat(60)}\n`);

    return {
      success: true,
      type: contentType,
      prompt,
      imageUrl,
      message,
    };
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`[CONTENT GENERATION] ❌ Error after ${duration}ms:`, error.message);
    console.error(`[CONTENT GENERATION] Error stack:`, error.stack);
    console.log(`${'='.repeat(60)}\n`);
    return { success: false, message: error.message };
  }
};

/**
 * Get latest content for a user
 */
export const getLatestContent = async (userId) => {
  try {
    const result = await pool.query(
      `SELECT id, date, prompt, image_url, image_base64, type, status, posted_at, created_at
       FROM content_history
       WHERE user_id = $1
       ORDER BY date DESC
       LIMIT 1`,
      [userId]
    );

    if (result.rows.length === 0) {
      return null;
    }

    return result.rows[0];
  } catch (error) {
    console.error('Error fetching latest content:', error);
    throw error;
  }
};

/**
 * Get all content history for a user
 */
export const getContentHistory = async (userId) => {
  try {
    const result = await pool.query(
      `SELECT id, date, prompt, image_url, type, status, posted_at, created_at
       FROM content_history
       WHERE user_id = $1
       ORDER BY date DESC`,
      [userId]
    );

    return result.rows;
  } catch (error) {
    console.error('Error fetching content history:', error);
    throw error;
  }
};

/**
 * Mark content as posted
 */
export const markContentAsPosted = async (contentId) => {
  try {
    await pool.query(
      'UPDATE content_history SET status = $1, posted_at = CURRENT_TIMESTAMP WHERE id = $2',
      ['posted', contentId]
    );
    return { success: true };
  } catch (error) {
    console.error('Error marking content as posted:', error);
    throw error;
  }
};


