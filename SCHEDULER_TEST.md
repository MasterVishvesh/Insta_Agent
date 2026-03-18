# Temporary scheduler test mode — how to enable & revert

## Enable (e.g. every 5 minutes)

Add to `.env`:

```env
SCHEDULER_TEST_INTERVAL_MINUTES=5
```

Optional:

- `SCHEDULER_TEST_REAL_INSTAGRAM=true` — actually call Instagram every tick (not recommended; spams your feed).
- Default: **dry-run** — marks content as posted, logs to `logs/scheduler-post.log`, prints `SCHEDULER POST COMPLETED` in the server console. **No Instagram API** unless you set the flag above.

Restart the server.

## What happens each tick

1. Regenerates **today’s** content (new image + caption + hashtags) for each active user with an influencer description.
2. Runs the “post” step: dry-run (mark posted + log) or real Instagram.

## Verify

- **Console**: look for lines between `######` and `SCHEDULER POST COMPLETED`.
- **Log file**: `logs/scheduler-post.log`
- **UI**: refresh Dashboard every few minutes — image/caption should change after each cycle (new generation overwrites today’s row; you may need to reload after the gen step completes).

## Revert to production

1. **Remove** `SCHEDULER_TEST_INTERVAL_MINUTES` from `.env` (or set to `0`).
2. **Remove** `SCHEDULER_TEST_REAL_INSTAGRAM` if you added it.
3. Restart the server.

Production behavior returns: midnight generation + posting at `SCHEDULER_POSTING_HOUR` (default 10).

## Optional: delete test log

You can delete `logs/scheduler-post.log` after testing.
