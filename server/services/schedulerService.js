import { pool } from '../config/database.js';
import { generateContentForUser } from './contentService.js';

/**
 * Daily trigger - checks all active users and generates content if needed
 * This runs automatically - system decides when to act
 */
export const runDailyContentGeneration = async () => {
  const startTime = Date.now();
  const timestamp = new Date().toISOString();
  
  try {
    console.log(`\n${'#'.repeat(60)}`);
    console.log(`[SCHEDULER] Daily content generation check started`);
    console.log(`[SCHEDULER] Timestamp: ${timestamp}`);
    console.log(`${'#'.repeat(60)}`);

    // Get all active users
    console.log(`[SCHEDULER] Fetching active users with descriptions...`);
    const usersResult = await pool.query(
      "SELECT id, username, influencer_description, last_generated_date, first_image_generated FROM users WHERE status = 'active' AND influencer_description IS NOT NULL"
    );

    const users = usersResult.rows;
    console.log(`[SCHEDULER] Found ${users.length} active users with descriptions`);

    if (users.length === 0) {
      console.log(`[SCHEDULER] No users to process`);
      console.log(`${'#'.repeat(60)}\n`);
      return {
        success: true,
        processed: 0,
        results: [],
      };
    }

    const today = new Date().toISOString().split('T')[0];
    console.log(`[SCHEDULER] Today's date: ${today}`);
    console.log(`[SCHEDULER] Processing ${users.length} users...\n`);

    const results = [];
    let successCount = 0;
    let skipCount = 0;
    let errorCount = 0;

    for (const user of users) {
      try {
        const lastDate = user.last_generated_date
          ? new Date(user.last_generated_date).toISOString().split('T')[0]
          : null;

        console.log(`[SCHEDULER] User ${user.id} (${user.username}):`);
        console.log(`[SCHEDULER]   - First image generated: ${user.first_image_generated}`);
        console.log(`[SCHEDULER]   - Last generated date: ${lastDate || 'Never'}`);

        // Check if new day or first generation
        const shouldGenerate =
          !user.first_image_generated || !lastDate || today > lastDate;

        if (shouldGenerate) {
          console.log(`[SCHEDULER]   - ✅ Needs generation (${!user.first_image_generated ? 'first time' : 'new day'})`);
          const result = await generateContentForUser(user.id);
          results.push({
            userId: user.id,
            username: user.username,
            success: result.success,
            type: result.type,
            message: result.message,
          });
          
          if (result.success) {
            successCount++;
          } else {
            errorCount++;
          }
        } else {
          console.log(`[SCHEDULER]   - ⏭️  Skipping (content already generated for today)`);
          skipCount++;
        }
      } catch (error) {
        console.error(`[SCHEDULER] ❌ Error processing user ${user.id}:`, error.message);
        errorCount++;
        results.push({
          userId: user.id,
          username: user.username,
          success: false,
          message: error.message,
        });
      }
    }

    const duration = Date.now() - startTime;
    console.log(`\n${'#'.repeat(60)}`);
    console.log(`[SCHEDULER] Daily content generation completed`);
    console.log(`[SCHEDULER] Total time: ${duration}ms`);
    console.log(`[SCHEDULER] Summary:`);
    console.log(`[SCHEDULER]   - Total users: ${users.length}`);
    console.log(`[SCHEDULER]   - ✅ Success: ${successCount}`);
    console.log(`[SCHEDULER]   - ⏭️  Skipped: ${skipCount}`);
    console.log(`[SCHEDULER]   - ❌ Errors: ${errorCount}`);
    console.log(`${'#'.repeat(60)}\n`);

    return {
      success: true,
      processed: users.length,
      successCount,
      skipCount,
      errorCount,
      results,
    };
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`[SCHEDULER] ❌ Fatal error after ${duration}ms:`, error.message);
    console.error(`[SCHEDULER] Error stack:`, error.stack);
    console.log(`${'#'.repeat(60)}\n`);
    throw error;
  }
};

/**
 * Start scheduler (runs every day at a specific time)
 * For now, we'll use a simple interval-based approach
 * In production, use a proper cron library like node-cron
 */
export const startScheduler = () => {
  const now = new Date();
  console.log(`\n${'*'.repeat(60)}`);
  console.log(`[SCHEDULER] Initializing content generation scheduler`);
  console.log(`[SCHEDULER] Start time: ${now.toISOString()}`);
  console.log(`[SCHEDULER] Schedule: Every 24 hours`);
  console.log(`[SCHEDULER] Running initial check now...`);
  console.log(`${'*'.repeat(60)}`);

  // Run immediately on start
  runDailyContentGeneration().catch((error) => {
    console.error(`[SCHEDULER] Initial run error:`, error);
  });

  // Then run every 24 hours
  const interval = 24 * 60 * 60 * 1000; // 24 hours in milliseconds
  const nextRun = new Date(now.getTime() + interval);
  
  console.log(`[SCHEDULER] Next scheduled run: ${nextRun.toISOString()}`);
  console.log(`[SCHEDULER] Interval: ${interval / 1000 / 60 / 60} hours`);
  console.log(`${'*'.repeat(60)}\n`);

  setInterval(() => {
    const runTime = new Date();
    console.log(`[SCHEDULER] Scheduled run triggered at ${runTime.toISOString()}`);
    runDailyContentGeneration().catch((error) => {
      console.error(`[SCHEDULER] Scheduled run error:`, error);
    });
  }, interval);

  console.log('✅ Content generation scheduler started successfully');
};


