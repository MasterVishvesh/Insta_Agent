import crypto from 'crypto';

const ALG = 'aes-256-cbc';
const IV_LEN = 16;
const KEY_LEN = 32;
const SALT = 'instagram-agent-token-salt';
const PREFIX = 'enc:';

function getKey() {
  const secret = process.env.INSTAGRAM_TOKEN_ENCRYPTION_KEY?.trim();
  if (!secret) return null;
  return crypto.scryptSync(secret, SALT, KEY_LEN);
}

/**
 * Encrypt a string (e.g. Instagram access token) for storage.
 * If INSTAGRAM_TOKEN_ENCRYPTION_KEY is not set, returns plaintext.
 */
export function encryptToken(plaintext) {
  if (plaintext == null || plaintext === '') return plaintext;
  const key = getKey();
  if (!key) return plaintext;
  try {
    const iv = crypto.randomBytes(IV_LEN);
    const cipher = crypto.createCipheriv(ALG, key, iv);
    const enc = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
    return PREFIX + Buffer.concat([iv, enc]).toString('base64');
  } catch (err) {
    console.error('[ENCRYPTION] Encrypt failed:', err.message);
    return plaintext;
  }
}

/**
 * Decrypt a string stored by encryptToken.
 * If value does not start with "enc:" or key is missing, returns value as-is (plaintext).
 */
export function decryptToken(value) {
  if (value == null || value === '') return value;
  const str = String(value).trim();
  if (!str.startsWith(PREFIX)) return str;
  const key = getKey();
  if (!key) return str;
  try {
    const buf = Buffer.from(str.slice(PREFIX.length), 'base64');
    const iv = buf.subarray(0, IV_LEN);
    const enc = buf.subarray(IV_LEN);
    const decipher = crypto.createDecipheriv(ALG, key, iv);
    return decipher.update(enc) + decipher.final('utf8');
  } catch (err) {
    console.error('[ENCRYPTION] Decrypt failed (value may be plaintext):', err.message);
    return str;
  }
}
