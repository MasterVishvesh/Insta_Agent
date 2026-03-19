import { pool } from '../config/database.js';
import { markContentAsPosted } from './contentService.js';
import { appendToLogFile, formatLogEntry } from '../utils/logger.js';
import { decryptToken } from '../utils/encryption.js';

const META_GRAPH_BASE = 'https://graph.facebook.com/v21.0';

function getPublicImageUrl(contentId) {
  const base = (process.env.PUBLIC_APP_URL || '').trim().replace(/\/$/, '');
  if (!base) return null;
  const path = `/api/content/image/${contentId}`;
  const secret = process.env.INSTAGRAM_IMAGE_SECRET?.trim();
  const qs = secret ? `?key=${encodeURIComponent(secret)}` : '';
  return `${base}${path}${qs}`;
}

/**
 * Log post event + loud console (test + production).
 */
export function logSchedulerPostEvent(userId, content, mode, extra = {}) {
  const caption = (content.caption || '').trim().slice(0, 200);
  const hashtags = (content.hashtags || '').trim().slice(0, 120);
  appendToLogFile(
    'scheduler-post.log',
    formatLogEntry('SCHEDULER POST', {
      timestamp: new Date().toISOString(),
      user_id: String(userId),
      content_id: String(content.id),
      mode,
      caption_preview: caption,
      hashtags,
      ...extra,
    })
  );
  console.log('\n' + '#'.repeat(60));
  console.log(`#  SCHEDULER POST COMPLETED  [${mode}]`);
  console.log(`#  user_id=${userId}  content_id=${content.id}`);
  console.log(`#  time: ${new Date().toISOString()}`);
  if (caption) console.log(`#  caption: ${caption.slice(0, 80)}${caption.length > 80 ? '...' : ''}`);
  console.log('#'.repeat(60) + '\n');
}

/**
 * @param {number} userId
 * @param {{ id: number, caption?: string, hashtags?: string, image_url?: string }} content
 * @param {{ dryRun?: boolean }} [options] - dryRun: mark posted + log only (scheduler test mode)
 */
export const publishScheduledContent = async (userId, content, options = {}) => {
  const caption = (content.caption || '').trim();
  const hashtags = (content.hashtags || '').trim();
  const fullCaption = [caption, hashtags].filter(Boolean).join('\n\n');

  if (options.dryRun) {
    await markContentAsPosted(content.id);
    logSchedulerPostEvent(userId, content, 'TEST_DRY_RUN', { note: 'No Instagram API call' });
    return { success: true, message: 'Test dry-run post (marked posted)', dryRun: true };
  }

  const userResult = await pool.query(
    'SELECT instagram_access_token, instagram_user_id FROM users WHERE id = $1',
    [userId]
  );
  const user = userResult.rows[0];
  const rawToken = user?.instagram_access_token?.trim();
  const token = rawToken ? decryptToken(rawToken) : '';
  const igUserId = user?.instagram_user_id?.trim();

  if (!token || !igUserId) {
    console.log(
      `[INSTAGRAM] User ${userId}: not connected (missing token or instagram_user_id). Connect Instagram in app to auto-post.`
    );
    return { success: false, message: 'Instagram not connected' };
  }

  const imageUrl = getPublicImageUrl(content.id);
  if (!imageUrl) {
    console.error('[INSTAGRAM] PUBLIC_APP_URL is not set. Set it in .env so Meta can fetch the image.');
    return { success: false, message: 'PUBLIC_APP_URL not configured' };
  }

  const isTokenExpiredError = (err) => {
    if (err == null) return false;
    if (typeof err === 'string') return /access token|token.*expired|invalid.*token|session.*expired/i.test(err);
    const code = err.code ?? err.error_subcode;
    const msg = (err.message || '').toLowerCase();
    if (code === 190 || code === 463) return true;
    return /access token|token.*expired|invalid.*token|session.*expired/.test(msg);
  };

  const markTokenExpired = async (uid) => {
    try {
      await pool.query(
        'UPDATE users SET instagram_token_expired = TRUE WHERE id = $1',
        [uid]
      );
    } catch (e) {
      console.error('[INSTAGRAM] Failed to set token_expired:', e.message);
    }
  };

  try {
    const createRes = await fetch(
      `${META_GRAPH_BASE}/${igUserId}/media?` +
        new URLSearchParams({
          image_url: imageUrl,
          caption: fullCaption,
          access_token: token,
        }),
      { method: 'POST' }
    );
    const createData = await createRes.json();

    if (!createData.id) {
      const errObj = createData.error || {};
      const err = errObj.message || JSON.stringify(createData);
      console.error('[INSTAGRAM] Create container failed:', err);
      if (isTokenExpiredError(errObj)) {
        await markTokenExpired(userId);
        return { success: false, message: 'Instagram token expired. Please reconnect your account in the app.', tokenExpired: true };
      }
      return { success: false, message: typeof err === 'string' ? err : errObj.message || 'Instagram API error' };
    }

    const creationId = createData.id;

    const publishRes = await fetch(
      `${META_GRAPH_BASE}/${igUserId}/media_publish?` +
        new URLSearchParams({
          creation_id: creationId,
          access_token: token,
        }),
      { method: 'POST' }
    );
    const publishData = await publishRes.json();

    if (publishData.error) {
      const errObj = publishData.error;
      console.error('[INSTAGRAM] Publish failed:', errObj.message);
      if (isTokenExpiredError(errObj)) {
        await markTokenExpired(userId);
        return { success: false, message: 'Instagram token expired. Please reconnect your account in the app.', tokenExpired: true };
      }
      return { success: false, message: errObj.message || 'Publish failed' };
    }

    await markContentAsPosted(content.id);
    logSchedulerPostEvent(userId, content, 'INSTAGRAM_LIVE', { ig_media_id: publishData.id || '' });
    console.log(`[INSTAGRAM] ✅ User ${userId} content ${content.id} published to Instagram.`);
    return { success: true, message: 'Published to Instagram' };
  } catch (error) {
    console.error('[INSTAGRAM] Request error:', error.message);
    return { success: false, message: error.message };
  }
};
