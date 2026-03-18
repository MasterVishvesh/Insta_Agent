import { pool } from '../config/database.js';
import { generateScheduledDayContent } from './contentService.js';
import { publishScheduledContent } from './instagramService.js';

const testIntervalMinutes = parseInt(process.env.SCHEDULER_TEST_INTERVAL_MINUTES || '0', 10);
const isSchedulerTestMode = testIntervalMinutes > 0 && testIntervalMinutes <= 1440;
const TICK_MS = isSchedulerTestMode ? testIntervalMinutes * 60 * 1000 : 60 * 1000;

function getSchedulerNow() {
  const tz = process.env.SCHEDULER_TIMEZONE?.trim();
  if (tz) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    const h = parseInt(parts.find((p) => p.type === 'hour')?.value || '0', 10);
    const min = parseInt(parts.find((p) => p.type === 'minute')?.value || '0', 10);
    return { dateStr: `${y}-${m}-${d}`, hour: h, minute: min, tz };
  }
  const now = new Date();
  const dateStr = now.toISOString().split('T')[0];
  return { dateStr, hour: now.getHours(), minute: now.getMinutes(), tz: 'server-local' };
}

const inProgressGen = new Set();
const inProgressPost = new Set();

/**
 * TEMPORARY TEST MODE: every N minutes — regenerate today's content + run post step.
 * Remove SCHEDULER_TEST_INTERVAL_MINUTES from .env to revert to production behavior.
 */
export const runSchedulerTestCycle = async () => {
  const { dateStr: today } = getSchedulerNow();
  const useRealInstagram = process.env.SCHEDULER_TEST_REAL_INSTAGRAM === 'true';

  console.log(`\n${'='.repeat(60)}`);
  console.log(`[SCHEDULER TEST] Tick — generate + post for ${today} (dryRun=${!useRealInstagram})`);
  console.log(`${'='.repeat(60)}`);

  const usersResult = await pool.query(
    `SELECT id, username
     FROM users
     WHERE status = 'active' AND influencer_description IS NOT NULL
       AND (auto_schedule_enabled IS NULL OR auto_schedule_enabled = TRUE)`
  );

  for (const user of usersResult.rows) {
    if (inProgressGen.has(user.id)) continue;
    inProgressGen.add(user.id);
    try {
      const genResult = await generateScheduledDayContent(user.id, today);
      if (!genResult.success) {
        console.warn(`[SCHEDULER TEST] User ${user.id} gen failed: ${genResult.message}`);
        continue;
      }
      const contentRes = await pool.query(
        `SELECT id, caption, hashtags, image_url, status
         FROM content_history WHERE user_id = $1 AND date = $2::date LIMIT 1`,
        [user.id, today]
      );
      const row = contentRes.rows[0];
      if (!row?.image_url) {
        console.warn(`[SCHEDULER TEST] User ${user.id}: no image after gen`);
        continue;
      }
      const dryRun = !useRealInstagram;
      const postResult = await publishScheduledContent(user.id, row, { dryRun });
      if (!postResult.success && !dryRun) {
        console.log(`[SCHEDULER TEST] User ${user.id} post: ${postResult.message}`);
      }
    } finally {
      inProgressGen.delete(user.id);
    }
  }
};

export const runMidnightScheduledGeneration = async () => {
  const { dateStr: today, hour, minute } = getSchedulerNow();
  const isMidnightWindow = hour === 0 && minute < 30;
  const postingHourDefault = Math.min(23, Math.max(0, parseInt(process.env.SCHEDULER_POSTING_HOUR || '10', 10)));

  const usersResult = await pool.query(
    `SELECT id, username, posting_hour, last_midnight_generation_date, auto_schedule_enabled
     FROM users
     WHERE status = 'active' AND influencer_description IS NOT NULL
       AND (auto_schedule_enabled IS NULL OR auto_schedule_enabled = TRUE)`
  );

  for (const user of usersResult.rows) {
    if (inProgressGen.has(user.id)) continue;
    const ph = user.posting_hour != null ? user.posting_hour : postingHourDefault;
    const lastGen = user.last_midnight_generation_date
      ? String(user.last_midnight_generation_date).slice(0, 10)
      : null;

    const needsGen = lastGen !== today;
    const runMidnight = isMidnightWindow && needsGen;
    const runCatchUp = !isMidnightWindow && needsGen && hour < ph && minute < 59;

    if (!runMidnight && !runCatchUp) continue;

    inProgressGen.add(user.id);
    try {
      console.log(
        `[SCHEDULER] ${runMidnight ? 'Midnight' : 'Catch-up'} generation for user ${user.id} (${user.username}) → ${today}`
      );
      const result = await generateScheduledDayContent(user.id, today);
      if (!result.success) {
        console.warn(`[SCHEDULER] User ${user.id}: ${result.message}`);
      }
    } finally {
      inProgressGen.delete(user.id);
    }
  }
};

export const runScheduledPostingJob = async () => {
  const { dateStr: today, hour, minute } = getSchedulerNow();
  const postingHourDefault = Math.min(23, Math.max(0, parseInt(process.env.SCHEDULER_POSTING_HOUR || '10', 10)));

  const usersResult = await pool.query(
    `SELECT id, username, posting_hour
     FROM users
     WHERE status = 'active' AND influencer_description IS NOT NULL
       AND (auto_schedule_enabled IS NULL OR auto_schedule_enabled = TRUE)`
  );

  for (const user of usersResult.rows) {
    const ph = user.posting_hour != null ? user.posting_hour : postingHourDefault;
    if (hour !== ph || minute > 14) continue;
    if (inProgressPost.has(user.id)) continue;

    const contentRes = await pool.query(
      `SELECT id, caption, hashtags, image_url, status
       FROM content_history
       WHERE user_id = $1 AND date = $2::date
       LIMIT 1`,
      [user.id, today]
    );
    if (contentRes.rows.length === 0) {
      console.log(`[SCHEDULER POST] User ${user.id}: no content row for ${today}`);
      continue;
    }
    const row = contentRes.rows[0];
    if (row.status === 'posted' || !row.image_url) continue;

    inProgressPost.add(user.id);
    try {
      console.log(`[SCHEDULER POST] User ${user.id} posting scheduled content id=${row.id}`);
      const result = await publishScheduledContent(user.id, row);
      if (!result.success) {
        console.log(`[SCHEDULER POST] User ${user.id}: ${result.message || 'skip'}`);
      }
    } catch (e) {
      console.error(`[SCHEDULER POST] User ${user.id}:`, e.message);
    } finally {
      inProgressPost.delete(user.id);
    }
  }
};

export const schedulerTick = async () => {
  if (process.env.SCHEDULER_ENABLED === 'false') return;
  try {
    if (isSchedulerTestMode) {
      await runSchedulerTestCycle();
    } else {
      await runMidnightScheduledGeneration();
      await runScheduledPostingJob();
    }
  } catch (e) {
    console.error('[SCHEDULER] Tick error:', e.message);
  }
};

export const startScheduler = () => {
  const { dateStr, hour, minute, tz } = getSchedulerNow();
  console.log(`\n${'*'.repeat(60)}`);
  console.log(`[SCHEDULER] Time: ${dateStr} ${hour}:${String(minute).padStart(2, '0')} (${tz})`);
  if (isSchedulerTestMode) {
    console.log(`[SCHEDULER] ⚠️  TEST MODE: tick every ${testIntervalMinutes} min (gen + post)`);
    console.log(`[SCHEDULER] Remove SCHEDULER_TEST_INTERVAL_MINUTES to restore production. See SCHEDULER_TEST.md`);
    console.log(`[SCHEDULER] Dry-run (no Instagram): default. Set SCHEDULER_TEST_REAL_INSTAGRAM=true for live posts.`);
  } else {
    console.log(`[SCHEDULER] Posting hour: ${process.env.SCHEDULER_POSTING_HOUR || '10'}`);
    console.log(`[SCHEDULER] Midnight → generate; posting hour → publish`);
  }
  console.log(`${'*'.repeat(60)}\n`);

  schedulerTick().catch((e) => console.error('[SCHEDULER] Initial tick:', e));
  setInterval(() => schedulerTick().catch((e) => console.error('[SCHEDULER]', e)), TICK_MS);
  console.log(`✅ Scheduler running (${isSchedulerTestMode ? `${testIntervalMinutes}-minute` : '1-minute'} tick)`);
};
