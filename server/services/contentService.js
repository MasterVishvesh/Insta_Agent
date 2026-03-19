import { pool } from '../config/database.js';
import { generateImagePrompt, generateImage, generateCaptionAndHashtags, generatePromptCaptionAndHashtags } from './openaiService.js';
import { appendToLogFile, formatLogEntry } from '../utils/logger.js';

/**
 * Check if user needs new content today.
 * When ALLOW_DAILY_GENERATIONS > 0, uses daily_generation_slots table (persists across restarts).
 * @param {number} userId
 * @param {boolean} [consumeSlot=true] - If false, only check without consuming daily slot (for "generate prompt only" step)
 */
export const shouldGenerateNewContent = async (userId, consumeSlot = true) => {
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

    const dailyLimit = parseInt(process.env.ALLOW_DAILY_GENERATIONS || '0', 10);
    if (dailyLimit > 0) {
      const slotRes = await pool.query(
        'SELECT count FROM daily_generation_slots WHERE user_id = $1 AND slot_date = $2::date',
        [userId, today]
      );
      const count = slotRes.rows[0] ? parseInt(slotRes.rows[0].count, 10) : 0;
      if (count < dailyLimit) {
        if (consumeSlot) {
          await pool.query(
            `INSERT INTO daily_generation_slots (user_id, slot_date, count)
             VALUES ($1, $2::date, 1)
             ON CONFLICT (user_id, slot_date)
             DO UPDATE SET count = daily_generation_slots.count + 1`,
            [userId, today]
          );
        }
        const type = !user.first_image_generated ? 'preview' : 'post';
        return { shouldGenerate: true, type, reason: `Testing: ${count + 1}/${dailyLimit} today` };
      }
      return { shouldGenerate: false, reason: `Daily limit reached (${dailyLimit} per day for testing)` };
    }

    if (!user.first_image_generated) {
      return { shouldGenerate: true, type: 'preview', reason: 'First image generation' };
    }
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
 * Get past prompts for context (to avoid repetition). Fetches up to 50 so the LLM can avoid repeating any of them.
 */
const getPastPrompts = async (userId, limit = 50) => {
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
 * Get past captions for this user so the new caption is different every time (e.g. for 24h posts).
 */
const getPastCaptions = async (userId, limit = 30) => {
  try {
    const result = await pool.query(
      'SELECT caption FROM content_history WHERE user_id = $1 AND caption IS NOT NULL AND caption != \'\' ORDER BY date DESC LIMIT $2',
      [userId, limit]
    );
    return result.rows.map((row) => row.caption);
  } catch (error) {
    console.error('Error fetching past captions:', error);
    return [];
  }
};

/**
 * Generate prompt only (no image, no DB write). For user to review before approving image generation.
 * Does not consume daily slot; slot is consumed on approveAndGenerateImage.
 */
export const generatePromptOnly = async (userId) => {
  const requestTime = new Date().toISOString();
  try {
    appendToLogFile('prompt-generation.log', formatLogEntry('GENERATE PROMPT REQUESTED', {
      timestamp: requestTime,
      event: 'requested',
      user_id: String(userId),
    }));

    const checkResult = await shouldGenerateNewContent(userId, false);
    if (!checkResult.shouldGenerate) {
      appendToLogFile('prompt-generation.log', formatLogEntry('GENERATE PROMPT SKIPPED', {
        timestamp: new Date().toISOString(),
        user_id: String(userId),
        reason: checkResult.reason,
      }));
      return { success: false, message: checkResult.reason };
    }

    const userResult = await pool.query(
      'SELECT influencer_description, base_image_description, base_image FROM users WHERE id = $1',
      [userId]
    );
    if (userResult.rows.length === 0) {
      appendToLogFile('prompt-generation.log', formatLogEntry('GENERATE PROMPT SKIPPED', {
        timestamp: new Date().toISOString(),
        user_id: String(userId),
        reason: 'User not found',
      }));
      return { success: false, message: 'User not found' };
    }
    const user = userResult.rows[0];
    if (!user.influencer_description) {
      appendToLogFile('prompt-generation.log', formatLogEntry('GENERATE PROMPT SKIPPED', {
        timestamp: new Date().toISOString(),
        user_id: String(userId),
        reason: 'Influencer description not set',
      }));
      return { success: false, message: 'Influencer description not set' };
    }

    const todayFormatted = new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    const pastPrompts = await getPastPrompts(userId);
    const userPhotoContext = user.base_image_description?.trim() || null;

    const prompt = await generateImagePrompt(
      user.influencer_description,
      todayFormatted,
      pastPrompts,
      userPhotoContext
    );
    return {
      success: true,
      prompt,
      type: checkResult.type || 'preview',
    };
  } catch (error) {
    console.error('Error in generatePromptOnly:', error);
    appendToLogFile('prompt-generation.log', formatLogEntry('GENERATE PROMPT ERROR', {
      timestamp: new Date().toISOString(),
      user_id: String(userId),
      error: error.message || String(error),
    }));
    return { success: false, message: error.message };
  }
};

/**
 * Generate image from an approved prompt and save to DB. Consumes daily slot.
 */
export const approveAndGenerateImage = async (userId, approvedPrompt) => {
  const startTime = Date.now();
  try {
    if (!approvedPrompt || typeof approvedPrompt !== 'string' || !approvedPrompt.trim()) {
      return { success: false, message: 'Prompt is required' };
    }
    const prompt = approvedPrompt.trim();

    const checkResult = await shouldGenerateNewContent(userId, true);
    if (!checkResult.shouldGenerate) {
      return { success: false, message: checkResult.reason };
    }

    const userResult = await pool.query(
      'SELECT base_image, influencer_description FROM users WHERE id = $1',
      [userId]
    );
    if (userResult.rows.length === 0) return { success: false, message: 'User not found' };
    const referenceImageBase64 = userResult.rows[0].base_image?.trim() || null;
    const influencerDescription = userResult.rows[0].influencer_description?.trim() || '';

    const today = new Date().toISOString().split('T')[0];
    const contentType = checkResult.type || 'preview';
    const status = contentType === 'preview' ? 'preview' : 'pending';

    const pastCaptions = await getPastCaptions(userId);
    const { caption, hashtags } = await generateCaptionAndHashtags(prompt, influencerDescription, pastCaptions);

    const imageResult = await generateImage(prompt, referenceImageBase64, { influencerDescription });
    const imageUrl = imageResult.imageUrl;
    const imageBase64 = imageResult.imageBase64 || '';

    const insertResult = await pool.query(
      `INSERT INTO content_history (user_id, date, prompt, caption, hashtags, image_url, image_base64, type, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (user_id, date)
       DO UPDATE SET prompt = $3, caption = $4, hashtags = $5, image_url = $6, image_base64 = $7, type = $8, status = $9
       RETURNING id`,
      [userId, today, prompt, caption, hashtags, imageUrl, imageBase64, contentType, status]
    );
    const contentId = insertResult.rows[0]?.id;

    if (contentType === 'preview') {
      await pool.query(
        'UPDATE users SET first_image_generated = TRUE, last_generated_date = $1 WHERE id = $2',
        [today, userId]
      );
    } else {
      await pool.query(
        'UPDATE users SET last_generated_date = $1 WHERE id = $2',
        [today, userId]
      );
    }

    const message = contentType === 'preview' ? 'Preview image generated' : 'Content generated for posting';
    console.log(`[CONTENT GENERATION] ✅ ${message} (approved prompt) in ${Date.now() - startTime}ms`);
    return {
      success: true,
      type: contentType,
      contentId,
      prompt,
      caption,
      hashtags,
      imageUrl,
      message,
    };
  } catch (error) {
    console.error('Error in approveAndGenerateImage:', error);
    return { success: false, message: error.message };
  }
};

/**
 * Format YYYY-MM-DD as a long date string for the LLM (uses noon UTC to avoid TZ edge cases).
 */
const formatTargetDateForPrompt = (dateStr) => {
  const opts = {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  };
  if (process.env.SCHEDULER_TIMEZONE?.trim()) {
    opts.timeZone = process.env.SCHEDULER_TIMEZONE.trim();
  }
  return new Date(`${dateStr}T12:00:00`).toLocaleDateString('en-US', opts);
};

/**
 * Midnight / catch-up scheduler: generate full content for a calendar day (image + caption + hashtags).
 * Saves as type=post, status=pending (ready for posting at posting_hour).
 * Does not use shouldGenerateNewContent (scheduler-owned slot).
 */
export const generateScheduledDayContent = async (userId, targetDate) => {
  const startTime = Date.now();
  try {
    const userResult = await pool.query(
      'SELECT influencer_description, base_image_description, base_image FROM users WHERE id = $1 AND status = $2',
      [userId, 'active']
    );
    if (userResult.rows.length === 0) {
      return { success: false, message: 'User not found or inactive' };
    }
    const user = userResult.rows[0];
    if (!user.influencer_description?.trim()) {
      return { success: false, message: 'Influencer description not set' };
    }

    const userPhotoContext = user.base_image_description?.trim() || null;
    const referenceImageBase64 = user.base_image?.trim() || null;
    const dateFormatted = formatTargetDateForPrompt(targetDate);

    const pastPrompts = await getPastPrompts(userId);
    const pastCaptions = await getPastCaptions(userId);
    const { prompt, caption, hashtags } = await generatePromptCaptionAndHashtags(
      user.influencer_description,
      dateFormatted,
      pastPrompts,
      pastCaptions,
      userPhotoContext
    );

    const imageResult = await generateImage(prompt, referenceImageBase64, {
      influencerDescription: user.influencer_description?.trim() || '',
    });

    const insertResult = await pool.query(
      `INSERT INTO content_history (user_id, date, prompt, caption, hashtags, image_url, image_base64, type, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (user_id, date)
       DO UPDATE SET prompt = $3, caption = $4, hashtags = $5, image_url = $6, image_base64 = $7, type = $8, status = $9
       RETURNING id`,
      [
        userId,
        targetDate,
        prompt,
        caption,
        hashtags,
        imageResult.imageUrl,
        imageResult.imageBase64 || '',
        'post',
        'pending',
      ]
    );

    await pool.query(
      `UPDATE users SET
        last_midnight_generation_date = $1,
        last_generated_date = $1,
        first_image_generated = TRUE
       WHERE id = $2`,
      [targetDate, userId]
    );

    console.log(
      `[SCHEDULED GEN] ✅ User ${userId} content for ${targetDate} ready (pending post) in ${Date.now() - startTime}ms`
    );
    return {
      success: true,
      contentId: insertResult.rows[0]?.id,
      date: targetDate,
      message: `Scheduled content for ${targetDate} generated`,
    };
  } catch (error) {
    console.error(`[SCHEDULED GEN] ❌ User ${userId} date ${targetDate}:`, error.message);
    return { success: false, message: error.message };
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
    
    // Check if generation is needed (consume slot when doing full generation)
    console.log(`[CONTENT GENERATION] Checking if generation is needed...`);
    const checkResult = await shouldGenerateNewContent(userId, true);
    console.log(`[CONTENT GENERATION] Check result:`, checkResult);
    
    if (!checkResult.shouldGenerate) {
      console.log(`[CONTENT GENERATION] ⏭️  Skipping - ${checkResult.reason}`);
      return { success: false, message: checkResult.reason };
    }

    // Get user info: description + optional base photo for context/reference
    console.log(`[CONTENT GENERATION] Fetching user information...`);
    const userResult = await pool.query(
      'SELECT influencer_description, base_image_description, base_image FROM users WHERE id = $1',
      [userId]
    );

    if (userResult.rows.length === 0) {
      console.log(`[CONTENT GENERATION] ❌ User not found`);
      return { success: false, message: 'User not found' };
    }

    const user = userResult.rows[0];
    if (!user.influencer_description) {
      console.log(`[CONTENT GENERATION] ❌ Influencer description not set`);
      return { success: false, message: 'Influencer description not set' };
    }

    const userPhotoContext = user.base_image_description && user.base_image_description.trim()
      ? user.base_image_description.trim()
      : null;
    const referenceImageBase64 = user.base_image && user.base_image.trim()
      ? user.base_image.trim()
      : null;
    if (userPhotoContext) {
      console.log(`[CONTENT GENERATION] User photo context: yes (${userPhotoContext.length} chars)`);
    }
    if (referenceImageBase64) {
      console.log(`[CONTENT GENERATION] User reference image: yes (will use for image generation)`);
    }

    console.log(`[CONTENT GENERATION] ✅ User found`);
    console.log(`[CONTENT GENERATION] Description preview: "${user.influencer_description.substring(0, 100)}${user.influencer_description.length > 100 ? '...' : ''}"`);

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

    // One chat: prompt + caption + hashtags (uses full critical requirements + IMAGE PROMPT / CAPTION / HASHTAGS format)
    const pastCaptions = await getPastCaptions(userId);
    const { prompt, caption, hashtags } = await generatePromptCaptionAndHashtags(
      user.influencer_description,
      todayFormatted,
      pastPrompts,
      pastCaptions,
      userPhotoContext
    );

    // Generate image: prompt + optional user reference photo (for edits API)
    const imageResult = await generateImage(prompt, referenceImageBase64, {
      influencerDescription: user.influencer_description?.trim() || '',
    });
    const imageBase64 = imageResult.imageBase64;
    const imageUrl = imageResult.imageUrl; // Data URL for display

    // Save to database
    const contentType = checkResult.type || 'preview';
    const status = contentType === 'preview' ? 'preview' : 'pending';

    console.log(`[CONTENT GENERATION] Saving content to database...`);
    console.log(`[CONTENT GENERATION] Type: ${contentType}, Status: ${status}`);
    
    const insertResult = await pool.query(
      `INSERT INTO content_history (user_id, date, prompt, caption, hashtags, image_url, image_base64, type, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (user_id, date) 
       DO UPDATE SET prompt = $3, caption = $4, hashtags = $5, image_url = $6, image_base64 = $7, type = $8, status = $9
       RETURNING id`,
      [userId, today, prompt, caption, hashtags, imageUrl, imageBase64, contentType, status]
    );
    const contentId = insertResult.rows[0]?.id;
    console.log(`[CONTENT GENERATION] ✅ Content saved to database` + (contentId ? ` (id ${contentId})` : ''));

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
      contentId,
      prompt,
      caption,
      hashtags,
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
      `SELECT id, date, prompt, caption, hashtags, image_url, image_base64, type, status, posted_at, created_at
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

const DEFAULT_HISTORY_LIMIT = 20;
const MAX_HISTORY_LIMIT = 100;

/**
 * Get content history for a user with pagination.
 * @param {number} userId
 * @param {{ page?: number, limit?: number }} [options] - page 1-based, limit per page
 * @returns {{ rows: object[], total: number, hasMore: boolean }}
 */
export const getContentHistory = async (userId, options = {}) => {
  try {
    const page = Math.max(1, parseInt(options.page, 10) || 1);
    const limit = Math.min(MAX_HISTORY_LIMIT, Math.max(1, parseInt(options.limit, 10) || DEFAULT_HISTORY_LIMIT));
    const offset = (page - 1) * limit;

    const countResult = await pool.query(
      'SELECT COUNT(*) AS total FROM content_history WHERE user_id = $1',
      [userId]
    );
    const total = parseInt(countResult.rows[0].total, 10);

    const result = await pool.query(
      `SELECT id, date, prompt, caption, hashtags, image_url, type, status, posted_at, created_at
       FROM content_history
       WHERE user_id = $1
       ORDER BY date DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );

    const hasMore = offset + result.rows.length < total;
    return { rows: result.rows, total, hasMore, page, limit };
  } catch (error) {
    console.error('Error fetching content history:', error);
    throw error;
  }
};

/**
 * Update caption and hashtags for a content item (user can edit in UI).
 */
export const updateContentCaption = async (userId, contentId, caption, hashtags) => {
  try {
    const result = await pool.query(
      'UPDATE content_history SET caption = $1, hashtags = $2 WHERE id = $3 AND user_id = $4 RETURNING id',
      [caption ?? '', hashtags ?? '', contentId, userId]
    );
    if (result.rows.length === 0) {
      return { success: false, message: 'Content not found or not yours' };
    }
    return { success: true };
  } catch (error) {
    console.error('Error updating caption:', error);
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


