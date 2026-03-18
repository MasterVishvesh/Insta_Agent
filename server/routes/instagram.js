import express from 'express';
import jwt from 'jsonwebtoken';
import { pool } from '../config/database.js';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const router = express.Router();

const META_APP_ID = process.env.META_APP_ID?.trim();
const META_APP_SECRET = process.env.META_APP_SECRET?.trim();
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

const verifyToken = (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No token provided' });
    const decoded = jwt.verify(token, JWT_SECRET);
    req.userId = decoded.userId;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Invalid token' });
  }
};

/**
 * Start Instagram connect. Returns redirect URL for frontend to open (so SPA can send JWT and then redirect).
 * GET /api/instagram/connect with Authorization: Bearer <jwt> → { redirectUrl }.
 */
router.get('/connect', verifyToken, (req, res) => {
  if (!META_APP_ID) {
    return res.status(503).json({
      error: 'Instagram connect not configured',
      hint: 'Set META_APP_ID and META_APP_SECRET in .env and add redirect URI in Meta App.',
    });
  }
  const baseUrl = (process.env.PUBLIC_APP_URL || `http://localhost:${process.env.PORT || 5000}`).trim().replace(/\/$/, '');
  const redirectUri = `${baseUrl}/api/instagram/callback`;
  const state = Buffer.from(JSON.stringify({ userId: req.userId })).toString('base64url');
  const scope = [
    'instagram_basic',
    'instagram_content_publish',
    'pages_show_list',
    'pages_read_engagement',
  ].join(',');
  const redirectUrl = `https://www.facebook.com/v21.0/dialog/oauth?client_id=${META_APP_ID}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}&scope=${encodeURIComponent(scope)}&response_type=code`;
  res.json({ redirectUrl });
});

/**
 * OAuth callback: exchange code for token, get Instagram Business Account, store and redirect to frontend.
 */
router.get('/callback', async (req, res) => {
  const { code, state, error: fbError } = req.query;
  const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').trim().replace(/\/$/, '');

  if (fbError) {
    return res.redirect(`${frontendUrl}/dashboard?instagram=error&message=${encodeURIComponent(fbError)}`);
  }
  if (!code || !state || !META_APP_ID || !META_APP_SECRET) {
    return res.redirect(`${frontendUrl}/dashboard?instagram=error&message=missing_config`);
  }

  let userId;
  try {
    userId = JSON.parse(Buffer.from(state, 'base64url').toString()).userId;
  } catch (e) {
    return res.redirect(`${frontendUrl}/dashboard?instagram=error&message=invalid_state`);
  }

  const baseUrl = (process.env.PUBLIC_APP_URL || `http://localhost:${process.env.PORT || 5000}`).trim().replace(/\/$/, '');
  const redirectUri = `${baseUrl}/api/instagram/callback`;

  try {
    const tokenRes = await fetch(
      `https://graph.facebook.com/v21.0/oauth/access_token?` +
        new URLSearchParams({
          client_id: META_APP_ID,
          client_secret: META_APP_SECRET,
          redirect_uri: redirectUri,
          code,
        })
    );
    const tokenData = await tokenRes.json();
    if (tokenData.error) {
      return res.redirect(`${frontendUrl}/dashboard?instagram=error&message=${encodeURIComponent(tokenData.error.message)}`);
    }
    const shortLivedToken = tokenData.access_token;

    const longLivedRes = await fetch(
      `https://graph.facebook.com/v21.0/oauth/access_token?` +
        new URLSearchParams({
          grant_type: 'fb_exchange_token',
          client_id: META_APP_ID,
          client_secret: META_APP_SECRET,
          fb_exchange_token: shortLivedToken,
        })
    );
    const longLivedData = await longLivedRes.json();
    const accessToken = longLivedData.access_token || shortLivedToken;

    const pagesRes = await fetch(
      `https://graph.facebook.com/v21.0/me/accounts?access_token=${accessToken}`
    );
    const pagesData = await pagesRes.json();
    if (pagesData.error || !pagesData.data?.length) {
      return res.redirect(
        `${frontendUrl}/dashboard?instagram=error&message=${encodeURIComponent(pagesData.error?.message || 'No Facebook Page found. Create a Page and link it to your Instagram Business account.')}`
      );
    }

    const page = pagesData.data[0];
    const pageAccessToken = page.access_token;
    const pageId = page.id;

    const igAccountRes = await fetch(
      `https://graph.facebook.com/v21.0/${pageId}?fields=instagram_business_account&access_token=${pageAccessToken}`
    );
    const igAccountData = await igAccountRes.json();
    const igUserId = igAccountData.instagram_business_account?.id;

    if (!igUserId) {
      return res.redirect(
        `${frontendUrl}/dashboard?instagram=error&message=${encodeURIComponent('Instagram Business account not linked to this Page. In Meta Business Suite, connect your Instagram account to the Page.')}`
      );
    }

    await pool.query(
      'UPDATE users SET instagram_access_token = $1, instagram_user_id = $2 WHERE id = $3',
      [pageAccessToken, igUserId, userId]
    );

    res.redirect(`${frontendUrl}/dashboard?instagram=connected`);
  } catch (err) {
    console.error('[INSTAGRAM] Callback error:', err);
    res.redirect(`${frontendUrl}/dashboard?instagram=error&message=${encodeURIComponent(err.message)}`);
  }
});

/**
 * GET /api/instagram/status - return whether current user has Instagram connected (for UI).
 */
router.get('/status', verifyToken, async (req, res) => {
  try {
    const r = await pool.query(
      'SELECT instagram_user_id FROM users WHERE id = $1',
      [req.userId]
    );
    const connected = !!(r.rows[0]?.instagram_user_id);
    res.json({ connected });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
