# Instagram Agent - Architecture & Prompt Audit

**Date:** 2026-03-19
**Scope:** Full codebase review — prompts, architecture, frontend, security

---

## Prompts — The Critical Part

### Image Prompt Generation (`openaiService.js:101-176`)

**What's good:**
- Photorealism enforcement is well-thought-out (avoid smooth skin, HDR, etc.)
- Camera-specific language (35mm, 50mm, shallow DoF) helps image models
- Anti-repetition via past prompts list (last 20)
- Reference image identity preservation instructions are solid
- Social media optimization guidance

**Problems:**

1. **Contradictory instructions** — The prompt says "STATELESS GENERATION: Do NOT use any memory, past prompts" in section 1, then immediately says "Never repeat previous prompts: use past prompts as context" in section 7 and passes `pastPrompts` in the same system message. This is confusing to the LLM. It's told to ignore context *and* use context simultaneously.

2. **The prompt is too long and repetitive** — ~2000+ tokens of system prompt with overlapping sections. "Avoid overly artistic" appears in multiple places. "No explanation, output only the prompt" is stated twice. Long prompts with redundancy cause LLMs to drift and selectively ignore instructions.

3. **No aspect ratio or size specification** — Instagram posts are 1:1 (1080x1080) or 4:5 (1080x1350). The `images.generate()` call passes no `size` parameter. You'll get whatever the default is, which may not be Instagram-optimal.

4. **Temperature 0.85 is reasonable** but combined with "internally randomize the creative direction before generating" is double-randomizing. The LLM doesn't actually have an internal RNG — this instruction does nothing useful.

5. **The combined `generatePromptCaptionAndHashtags` duplicates 90% of the standalone prompt** — Lines 332-440 are essentially copy-pasted from 101-176 with caption instructions bolted on. Any fix needs to be applied in two places. This will rot.

6. **"Secondary Subjects" section** exists only in the combined function, not the standalone one. Inconsistent behavior depending on which path is used.

### Caption Generation (`openaiService.js:248-257`)

**What's good:**
- JSON output format is clean and parseable
- Past caption anti-repetition
- Max 4 hashtags is sensible for cleanliness

**Problems:**

7. **Only 2-4 hashtags is too few for Instagram reach.** Instagram allows 30, and research shows 8-15 is optimal for discovery. 4 hashtags severely limits organic reach.

8. **The "2-4 lines" caption constraint is too rigid.** Top influencers vary widely — sometimes one-liners perform best, sometimes longer storytelling. The LLM should be given more freedom here.

9. **The fallback at line 297-299** — if caption is a single line, it appends `\n\n✨`. Hardcoding an emoji as a fallback is hacky and will look robotic over time.

### Image Analysis (`openaiService.js:724-827`)

**What's good:**
- Fallback prompt if Vision API refuses is smart
- Focuses on visual/style elements, not personal attributes

**Problems:**

10. **The refusal detection** checks for "I'm sorry", "I can't", "cannot", "unable to" — but GPT-4o can refuse in many other ways ("I'm not able to", "I cannot assist", etc.). This is fragile pattern matching.

---

## Architecture

### What's Solid

- **Separation of concerns** is clean: routes -> services -> database
- **Parameterized SQL everywhere** — no injection risk
- **Daily slot system** with in-memory counter + DB tracking is elegant
- **Graceful fallback** from image edit -> text-to-image when reference fails
- **ON CONFLICT upsert** prevents duplicate content per user per day
- **Scheduler concurrency guards** (`inProgressGen`, `inProgressPost` Sets) prevent double-processing
- **Timezone-aware scheduler** using `Intl.DateTimeFormat`

### Structural Issues

11. **Base64 images stored in PostgreSQL** (`base_image TEXT`, `image_base64 TEXT`) — This is a significant scalability problem. A single GPT-image output is ~1-4MB base64. With 100 users x 365 days = 36,500 rows of multi-MB text. PostgreSQL is not designed for this. Should use object storage (S3/R2/Supabase Storage) with URL references.

12. **`dailyGenerationCounts` is in-memory** (contentService.js) — This resets on every server restart. In production, a user could generate twice if the server restarts mid-day. Should be tracked in the DB.

13. **JWT secret fallback**: `process.env.JWT_SECRET || 'your-secret-key-change-in-production'` — This is a security vulnerability. If the env var is missing, *all* tokens share a known hardcoded secret. Should throw on startup if missing.

14. **`verifyToken` middleware is duplicated** — It exists in both `content.js` and `auth.js`. Should be a shared middleware.

15. **No rate limiting** on any endpoint. The `/generate` endpoint triggers expensive OpenAI calls. A malicious user or bot could rack up massive API costs with rapid requests.

16. **No request body size limit** for the reference photo upload. A user could POST a 50MB base64 image and crash the server. Express default is ~100KB for JSON but this should be explicitly set.

17. **Instagram token storage** — The access token is stored in plain text in PostgreSQL. Should be encrypted at rest. Also, there's no token refresh mechanism — Meta short-lived tokens expire in ~1 hour, long-lived in 60 days. The token will silently expire and posting will fail with no notification to the user.

18. **`process.exit(-1)` on pool error** (database.js:29) — This kills the entire process on any idle client error. In production with a process manager this causes restart loops. Should log and handle gracefully.

19. **No health check for OpenAI** — If the API key is invalid or quota is exhausted, the user gets a generic "Failed to generate" error. Should validate on startup.

---

## Frontend Issues

20. **`handleToggleAutoPosting`** (Dashboard.jsx) only toggles local state — it never calls the backend API. The pause/resume is purely cosmetic. The scheduler will keep posting regardless.

21. **`handlePostNow`** (Dashboard.jsx) only opens a preview modal — there's no actual "post now" API call. The button is misleading.

22. **Hardcoded default caption** — Shows before any content is loaded, creating a confusing UX where users see content that isn't theirs.

23. **`alert()` for all user feedback** — This is poor UX. Should use toast notifications or inline messages.

24. **No error boundary** — If any component throws, the whole app crashes to a white screen.

25. **Content history loads ALL records** with no pagination. After a year, that's 365+ rows with image URLs. Will become slow.

---

## Scores

| Area | Score | Notes |
|------|-------|-------|
| Prompts | 6.5/10 | Decent results but contradictory instructions, duplicated code, rigid constraints |
| Architecture | 7/10 | Clean separation, good DB design, but scalability and security gaps |
| Frontend | 5.5/10 | Functional but several buttons are cosmetic, poor error UX |
| Security | 5/10 | Hardcoded JWT fallback, no rate limiting, plaintext token storage |

---

## Will It Generate Quality Output?

For the first 10-20 posts, yes — probably good quality. But over time:

- The anti-repetition system sends up to 20 past prompts in the system message, which will eat tokens and degrade prompt quality as history grows
- The contradictory "stateless but use history" instruction means the LLM picks whichever interpretation it wants per call
- No feedback loop — the system never learns which posts performed well
- Limited hashtag strategy will hurt discovery

---

## Top Priority Fixes

1. **Fix the contradictory prompt instructions** — Remove "stateless generation" section or rewrite it to say "use history only for anti-repetition, not for stylistic continuity"
2. **Move images out of PostgreSQL** — Use S3/R2/Supabase Storage with URL references
3. **Wire up frontend buttons** — Post Now and Pause Auto-Posting currently do nothing
4. **Add rate limiting** — Protect expensive OpenAI endpoints
5. **Remove hardcoded JWT fallback** — Throw on startup if `JWT_SECRET` is missing
