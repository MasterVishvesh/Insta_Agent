import OpenAI from 'openai';
import dotenv from 'dotenv';
import { File } from 'formdata-node';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { appendToLogFile, formatLogEntry } from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config({ path: join(__dirname, '..', '..', '.env') });

const isMockOpenAIEnabled = () => {
  const v = `${process.env.MOCK_OPENAI || ''}`.trim().toLowerCase();
  return v === 'true' || v === '1' || v === 'yes' || v === 'on';
};

// 1x1 transparent PNG (useful for immediate local testing)
const MOCK_IMAGE_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZcAAAAASUVORK5CYII=';

/** Strip data URL prefix if present so we have raw base64 for decoding. */
function normalizeBase64Image(input) {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  const match = trimmed.match(/^data:image\/\w+;base64,(.+)$/);
  return match ? match[1].trim() : trimmed;
}

// Lazy initialization of OpenAI client to avoid errors if API key is missing
let openai = null;

const getOpenAIClient = () => {
  if (!openai) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is missing or empty. Please set it in your .env file.');
    }
    openai = new OpenAI({
      apiKey: apiKey,
    });
  }
  return openai;
};

/**
 * Generate a detailed image-generation prompt from the influencer description.
 *
 * LLM's role (only job):
 * 1. Understand the influencer description deeply (niche, style, audience, tone).
 * 2. Produce a single, detailed prompt for the image model (GPT-Image-1.5) so it can
 *    generate an image with no other context.
 * 3. Make the prompt specific to the given date: when relevant to the niche, incorporate
 *    current date, season, and current affairs/trending topics so the image feels timely.
 * 4. Never repeat previous prompts: use past prompts as context and create something
 *    clearly different in theme, angle, or visual idea.
 *
 * @param {string} influencerDescription - User's niche/description
 * @param {string} todayDate - Human-readable date (e.g. "Thursday, March 6, 2025")
 * @param {string[]} pastPrompts - Previous prompts (most recent last) to avoid repetition
 * @param {string} [userPhotoContext] - Optional: visual description of user's uploaded reference photo (style/person) so the prompt can reference it
 */
export const generateImagePrompt = async (
  influencerDescription,
  todayDate,
  pastPrompts = [],
  userPhotoContext = null
) => {
  const startTime = Date.now();
  try {
    if (isMockOpenAIEnabled()) {
      const safeDesc = (influencerDescription || '').trim().slice(0, 140);
      const prompt = `MOCK PROMPT (${todayDate}): Create a clean, modern Instagram graphic about "${safeDesc}". Use bold typography and a minimal layout.`;
      console.log(`\n[PROMPT GENERATION] MOCK_OPENAI enabled — returning mock prompt`);
      const duration = Date.now() - startTime;
      appendToLogFile('prompt-generation.log', formatLogEntry('PROMPT GENERATION (MOCK)', {
        timestamp: new Date().toISOString(),
        model: 'mock',
        influencer_description: (influencerDescription || '').trim().slice(0, 500),
        generated_prompt: prompt,
        duration_ms: String(duration),
      }));
      return prompt;
    }

    console.log(`\n[PROMPT GENERATION] Starting prompt generation...`);
    console.log(`[PROMPT GENERATION] Date: ${todayDate}`);
    console.log(`[PROMPT GENERATION] Description length: ${influencerDescription.length} characters`);
    console.log(`[PROMPT GENERATION] Past prompts: ${pastPrompts.length}`);
    if (userPhotoContext) {
      console.log(`[PROMPT GENERATION] User photo context: provided (${userPhotoContext.length} chars)`);
    }

    if (pastPrompts.length > 0) {
      console.log(`[PROMPT GENERATION] Recent prompts (avoid repeating):`);
      pastPrompts.slice(-5).forEach((p, i) => {
        console.log(`[PROMPT GENERATION]   ${i + 1}. ${(p || '').substring(0, 80)}...`);
      });
    }

    const systemPrompt = `You are a world-class AI prompt engineer and visual artist specializing in creating high-quality prompts for image generation models like Midjourney, DALL·E, and Stable Diffusion.

Your task is to transform a simple idea into a highly detailed, visually stunning, and social-media-ready image prompt.

CRITICAL REQUIREMENTS:

1. STATELESS GENERATION (VERY IMPORTANT):
- Treat every request as completely NEW and independent.
- Do NOT use any memory, past prompts, previous images, or prior context.
- If a new reference image is provided, ignore ALL previous images and prompts.
- Generate the prompt ONLY based on the current input and current reference image.

2. VARIATION & UNIQUENESS:
- Every time you generate a prompt, it MUST be significantly different from previous outputs.
- Randomly vary:
  • environment (for example: indoor, outdoor, realistic urban, natural settings, real locations)
  • lighting (for example: natural light, soft window light, overcast daylight, practical lighting, neon, dramatic, cinematic)
  • camera angles (for example: eye-level, handheld shot, candid framing, natural perspective)
- Avoid overly artistic, surreal, fantasy, or exaggerated styles unless explicitly requested.
- Ensure each output feels natural, candid, and realistic.
- Internally randomize the creative direction before generating.

3. REFERENCE IMAGE HANDLING (if user uploads photo):
- Preserve identity EXACTLY (face, structure, skin tone, gender).
- Do NOT distort or modify facial features.
- Maintain natural human imperfections (skin texture, pores, asymmetry).
- Only change environment, outfit, lighting, and style.
- Use phrases like: "same person as reference image", "consistent face", "retain identity".

4. PHOTOREALISM ENFORCEMENT :
- The image MUST look like a real photograph, not AI-generated or digitally illustrated.
- Try to Avoid:
  • overly smooth skin
  • unrealistic symmetry
  • excessive sharpness or HDR
  • artificial lighting effects (neon glow unless realistic)
- Include:
  • natural skin texture, pores, slight imperfections
  • realistic lighting falloff and shadows
  • slight noise/grain (like real camera)
  • natural color tones (avoid oversaturation)
  • candid or documentary-style composition
- Prefer:
  • DSLR / smartphone photography look
  • real-world camera behavior
 ${userPhotoContext ? `\nCURRENT USER REFERENCE IMAGE (ONLY use this, ignore any previous ones):\n${userPhotoContext}\n` : ''}

 5. PROMPT ENHANCEMENT:
- Expand the idea with rich but realistic details:
  • subject
  • real-world background
  • natural environment interaction
  • authentic lighting and shadows
- Add camera details (optional but realistic):
  • 35mm / 50mm / 85mm lens
  • shallow depth of field (natural, not extreme)
  • handheld or slight motion blur if relevant
- Avoid overusing terms like "ultra-detailed", "8K", "hyper-realistic".

6. SOCIAL MEDIA OPTIMIZATION:
- Make it visually appealing but still natural and believable.
- Focus on candid, lifestyle, influencer-style photography.
- Avoid overly "perfect" or artificial aesthetics.

7. OUTPUT FORMAT:
- Generate:
  • 1 MAIN PROMPT

8. NO EXPLANATION:
- Output ONLY the prompt.
- Do NOT include labels, numbering, or extra text.

${pastPrompts.length > 0 ? `\n7. PROMPTS ALREADY USED (never repeat these):\n${pastPrompts.slice(-20).map((p, i) => `${i + 1}. ${(p || '').trim().slice(0, 200)}`).join('\n')}\n` : ''}

INPUT IDEA:
"${(influencerDescription || '').trim()}"`;

    const userMessage = `Today's context: ${todayDate}. Generate 1 MAIN PROMPT. Output ONLY that single prompt, no labels or explanation.`;

    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage },
    ];

    const model = process.env.OPENAI_CHAT_MODEL || 'gpt-4o';
    console.log(`[PROMPT GENERATION] Calling ${model}...`);

    const response = await getOpenAIClient().chat.completions.create({
      model,
      messages,
      temperature: 0.85,
      max_tokens: 1500,
    });

    const rawContent = response.choices[0].message.content.trim();
    const duration = Date.now() - startTime;

    // Parse response: use MAIN PROMPT for image generation; variations could be shown in UI later
    const mainPromptMatch = rawContent.match(/\bMAIN PROMPT\s*:?\s*\n?([\s\S]*?)(?=\n\s*VARIATION\s*1\s*:?|$)/i);
    const prompt = mainPromptMatch ? mainPromptMatch[1].trim() : rawContent.split(/\n\s*VARIATION\s*1\s*:?/i)[0].trim().replace(/^MAIN\s*PROMPT\s*:?\s*/i, '') || rawContent;

    console.log(`[PROMPT GENERATION] ✅ Success! Generated prompt length: ${prompt.length} chars`);
    console.log(`[PROMPT GENERATION] "${prompt.substring(0, 120)}${prompt.length > 120 ? '...' : ''}"`);
    console.log(`[PROMPT GENERATION] Time: ${duration}ms, Tokens: ${response.usage?.total_tokens || 'N/A'}`);

    appendToLogFile('prompt-generation.log', formatLogEntry('PROMPT GENERATION (GPT)', {
      timestamp: new Date().toISOString(),
      model,
      influencer_description: (influencerDescription || '').trim().slice(0, 500),
      system_prompt: systemPrompt.slice(0, 2000) + (systemPrompt.length > 2000 ? '...' : ''),
      user_message: userMessage,
      generated_prompt: prompt,
      tokens: String(response.usage?.total_tokens ?? 'N/A'),
      duration_ms: String(duration),
    }));

    return prompt;
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`[PROMPT GENERATION] ❌ Error after ${duration}ms:`, error.message);
    throw new Error('Failed to generate image prompt');
  }
};

/**
 * Generate an Instagram caption and up to 4 hashtags for the image described by the prompt.
 * Caption must be 2–4 lines; each post should have a different caption (use past captions to avoid repetition).
 *
 * @param {string} imagePrompt - The image-generation prompt (describes the image)
 * @param {string} influencerDescription - User's niche/description for tone and style
 * @param {string[]} pastCaptions - Recent captions (most recent last) so this one is different
 * @returns {{ caption: string, hashtags: string }}
 */
export const generateCaptionAndHashtags = async (
  imagePrompt,
  influencerDescription,
  pastCaptions = []
) => {
  const startTime = Date.now();
  try {
    if (isMockOpenAIEnabled()) {
      const caption = `Mock caption for today's post.\nFresh and unique every time.`;
      const hashtags = '#Lifestyle #Daily #Inspire #Motivation';
      console.log(`[CAPTION GENERATION] MOCK_OPENAI — returning mock caption + hashtags`);
      return { caption, hashtags };
    }

    const systemPrompt = `You are an expert at writing engaging Instagram captions and hashtags.

Your task: given a description of an image (the "image prompt"), write:
1. CAPTION: Exactly 2 to 4 lines of text. Engaging, authentic, and suitable for the influencer's niche. No hashtags inside the caption.
2. HASHTAGS: Exactly 2 to 4 hashtags (maximum 4), space-separated, e.g. #Fitness #Morning #Lifestyle #Motivation. Relevant to the image and niche.

RULES:
- Every caption MUST be clearly different from previous ones. Vary tone, opening line, and angle. Do not repeat phrases or structures from the "Past captions" list.
- Caption should feel personal and match the influencer's style described below.
- Output valid JSON only, no markdown or extra text: {"caption":"...","hashtags":"#A #B #C #D"}`;

    const userContent = `Influencer niche/description:
${(influencerDescription || '').trim()}

Image (what the post shows):
${(imagePrompt || '').trim().slice(0, 800)}

${pastCaptions.length > 0 ? `Past captions (write something clearly different):\n${pastCaptions.slice(-15).map((c, i) => `${i + 1}. ${(c || '').trim().slice(0, 200)}`).join('\n')}` : ''}

Respond with JSON only: {"caption":"...","hashtags":"#X #Y #Z"}`;

    const model = process.env.OPENAI_CHAT_MODEL || 'gpt-4o';
    const response = await getOpenAIClient().chat.completions.create({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent },
      ],
      temperature: 0.9,
      max_tokens: 400,
    });

    const raw = response.choices[0].message.content.trim();
    const duration = Date.now() - startTime;

    // Strip markdown code block if present
    const jsonStr = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, '').trim();
    const parsed = JSON.parse(jsonStr);
    let caption = typeof parsed.caption === 'string' ? parsed.caption.trim() : '';
    let hashtags = typeof parsed.hashtags === 'string' ? parsed.hashtags.trim() : '';

    // Enforce max 4 hashtags: take first 4
    const tagList = hashtags.split(/\s+/).filter((t) => /^#\w+/.test(t) || t.startsWith('#'));
    if (tagList.length > 4) {
      hashtags = tagList.slice(0, 4).join(' ');
    }

    // Ensure caption is at least 2 lines (append a line if single line)
    const lines = caption.split(/\n/).filter((l) => l.trim());
    if (lines.length === 1 && lines[0].length > 20) {
      caption = lines[0] + '\n\n✨';
    }

    console.log(`[CAPTION GENERATION] ✅ Caption ${caption.length} chars, hashtags: ${hashtags} (${duration}ms)`);
    return { caption, hashtags };
  } catch (error) {
    console.error(`[CAPTION GENERATION] ❌ Error:`, error.message);
    throw new Error('Failed to generate caption and hashtags');
  }
};

/**
 * Generate image prompt + caption + hashtags in ONE chat call using the full critical requirements.
 * Output format: IMAGE PROMPT: ... CAPTION: ... HASHTAGS: ...
 * @returns {{ prompt: string, caption: string, hashtags: string }}
 */
export const generatePromptCaptionAndHashtags = async (
  influencerDescription,
  todayDate,
  pastPrompts = [],
  pastCaptions = [],
  userPhotoContext = null
) => {
  const startTime = Date.now();
  try {
    if (isMockOpenAIEnabled()) {
      const safeDesc = (influencerDescription || '').trim().slice(0, 140);
      return {
        prompt: `MOCK PROMPT (${todayDate}): Create a clean, modern Instagram graphic about "${safeDesc}".`,
        caption: `Mock caption for today's post.\nFresh and unique every time.`,
        hashtags: '#Lifestyle #Daily #Inspire #Motivation',
      };
    }

    const systemPrompt = `You are a world-class AI prompt engineer and visual artist specializing in creating high-quality prompts for image generation models like Midjourney, DALL·E, and Stable Diffusion.

Your task is to transform a simple idea into a highly detailed, visually stunning, and social-media-ready image prompt, plus an Instagram caption and hashtags.

CRITICAL REQUIREMENTS:

1. STATELESS GENERATION (VERY IMPORTANT):
- Treat every request as completely NEW and independent.
- Do NOT use any memory, past prompts, previous images, or prior context.
- If a new reference image is provided, ignore ALL previous images and prompts.
- Generate the prompt ONLY based on the current input and current reference image.

2. VARIATION & UNIQUENESS:
- Every time you generate a prompt, it MUST be significantly different from previous outputs.
- Randomly vary:
  • environment (for example: indoor, outdoor, realistic urban, natural settings, real locations)
  • lighting (for example: natural light, soft window light, overcast daylight, practical lighting, neon, dramatic, cinematic)
  • camera angles (for example: eye-level, handheld shot, candid framing, natural perspective)
- Avoid overly artistic, surreal, fantasy, or exaggerated styles unless explicitly requested.
- Ensure each output feels natural, candid, and realistic.
- Internally randomize the creative direction before generating.

3. REFERENCE IMAGE HANDLING (if user uploads photo):
- Preserve identity EXACTLY (face, structure, skin tone, gender).
- Do NOT distort or modify facial features.
- Maintain natural human imperfections (skin texture, pores, asymmetry).
- Only change environment, outfit, lighting, and style.
- Use phrases like: "same person as reference image", "consistent face", "retain identity".
${userPhotoContext ? `\nCURRENT USER REFERENCE IMAGE (ONLY use this, ignore any previous ones):\n${userPhotoContext}\n` : ''}

4. SECONDARY SUBJECTS (HUMANS) HANDLING:
- Additional people should be included ONLY if it naturally fits the scene.
- It is NOT required to include other humans.
- If included:
  • They must look realistic and natural (like real background people).
  • Avoid distorted faces, repetition, or symmetry issues.
  • Keep them in the background or slightly out of focus.
  • Do NOT distract from the main subject.
  • Use candid actions (walking, talking, motion blur).
- Avoid unnecessary crowds.
- Ensure correct proportions, lighting, and perspective.
- Background people should resemble candid street photography, not posed subjects.

5. PHOTOREALISM ENFORCEMENT:
- The image MUST look like a real photograph, not AI-generated or digitally illustrated.
- Try to Avoid:
  • overly smooth skin
  • unrealistic symmetry
  • excessive sharpness or HDR
  • artificial lighting effects (neon glow unless realistic)
- Include:
  • natural skin texture, pores, slight imperfections
  • realistic lighting falloff and shadows
  • slight noise/grain (like real camera)
  • natural color tones (avoid oversaturation)
  • candid or documentary-style composition
- Prefer:
  • DSLR / smartphone photography look
  • real-world camera behavior

6. PROMPT ENHANCEMENT:
- Expand the idea with rich but realistic details:
  • subject
  • real-world background
  • natural environment interaction
  • authentic lighting and shadows
- Add camera details (optional but realistic):
  • 35mm / 50mm / 85mm lens
  • shallow depth of field (natural, not extreme)
  • handheld or slight motion blur if relevant
- Avoid overusing terms like "ultra-detailed", "8K", "hyper-realistic".

7. SOCIAL MEDIA OPTIMIZATION:
- Make it visually appealing but still natural and believable.
- Focus on candid, lifestyle, influencer-style photography.
- Avoid overly "perfect" or artificial aesthetics.

8. SOCIAL MEDIA CONTENT GENERATION:
- Generate a caption suitable for Instagram/social platforms.
- Caption must be 2–4 lines (short, engaging, natural, human-like).
- Match the mood and story of the generated image.
- Caption should feel like written by a real influencer, not AI.
- Add up to 4 relevant hashtags only.
- Hashtags should be niche, clean, and aligned with the content.
- Avoid spammy or generic hashtags.

9. OUTPUT FORMAT:
- Generate:
  • IMAGE PROMPT
  • CAPTION (2–4 lines)
  • HASHTAGS (max 4)

10. NO EXPLANATION:
- Output in this exact format:

IMAGE PROMPT:
<single prompt>

CAPTION:
<2–4 lines>

HASHTAGS:
#tag1 #tag2 #tag3 #tag4

${pastPrompts.length > 0 ? `\nPROMPTS ALREADY USED (never repeat these):\n${pastPrompts.slice(-20).map((p, i) => `${i + 1}. ${(p || '').trim().slice(0, 200)}`).join('\n')}\n` : ''}
${pastCaptions.length > 0 ? `\nCAPTIONS ALREADY USED (write something clearly different):\n${pastCaptions.slice(-15).map((c, i) => `${i + 1}. ${(c || '').trim().slice(0, 200)}`).join('\n')}\n` : ''}

INPUT IDEA:
"${(influencerDescription || '').trim()}"`;

    const userMessage = `Today's context: ${todayDate}. Generate IMAGE PROMPT, CAPTION, and HASHTAGS in the exact format above.`;

    const model = process.env.OPENAI_CHAT_MODEL || 'gpt-4o';
    console.log(`[PROMPT+CAPTION] Calling ${model} (1 chat for prompt + caption + hashtags)...`);

    const response = await getOpenAIClient().chat.completions.create({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage },
      ],
      temperature: 0.85,
      max_tokens: 1800,
    });

    const rawContent = response.choices[0].message.content.trim();
    const duration = Date.now() - startTime;

    // Parse IMAGE PROMPT: ... CAPTION: ... HASHTAGS: ... format
    const imagePromptMatch = rawContent.match(/IMAGE\s*PROMPT\s*:?\s*\n?([\s\S]*?)(?=\n\s*CAPTION\s*:?|$)/i);
    const captionMatch = rawContent.match(/CAPTION\s*:?\s*\n?([\s\S]*?)(?=\n\s*HASHTAGS\s*:?|$)/i);
    const hashtagsMatch = rawContent.match(/HASHTAGS\s*:?\s*\n?([\s\S]*?)$/i);

    let prompt = imagePromptMatch ? imagePromptMatch[1].trim() : '';
    let caption = captionMatch ? captionMatch[1].trim() : '';
    let hashtags = hashtagsMatch ? hashtagsMatch[1].trim() : '';

    if (!prompt) {
      // Fallback: treat whole response as prompt if parsing fails
      prompt = rawContent.split(/\n\s*CAPTION\s*:?/i)[0].replace(/^IMAGE\s*PROMPT\s*:?\s*/i, '').trim() || rawContent.slice(0, 1500);
    }

    const tagList = hashtags.split(/\s+/).filter((t) => /#\w+/.test(t) || t.startsWith('#'));
    if (tagList.length > 4) hashtags = tagList.slice(0, 4).join(' ');

    const lines = caption.split(/\n/).filter((l) => l.trim());
    if (lines.length === 1 && lines[0].length > 20) caption = lines[0] + '\n\n✨';

    console.log(`[PROMPT+CAPTION] ✅ Prompt ${prompt.length} chars, caption ${caption.length} chars, hashtags: ${hashtags} (${duration}ms)`);
    appendToLogFile('prompt-generation.log', formatLogEntry('PROMPT+CAPTION (COMBINED)', {
      timestamp: new Date().toISOString(),
      model,
      influencer_description: (influencerDescription || '').trim().slice(0, 500),
      generated_prompt: prompt.slice(0, 500),
      duration_ms: String(duration),
      tokens: String(response.usage?.total_tokens ?? 'N/A'),
    }));
    return { prompt, caption, hashtags };
  } catch (error) {
    console.error(`[PROMPT+CAPTION] ❌ Error:`, error.message);
    throw new Error('Failed to generate prompt, caption and hashtags');
  }
};

/**
 * Generate image using GPT-Image-1.5 (or configured model).
 * When referenceImageBase64 is provided, uses the image-edits flow so the output
 * is based on the user's photo + prompt (e.g. same style or person).
 *
 * @param {string} prompt - Image prompt from the LLM
 * @param {string} [referenceImageBase64] - Optional: user's uploaded photo as base64 (for edits API)
 * @param {{ influencerDescription?: string }} [options] - Optional: for logging (influencer description)
 */
export const generateImage = async (prompt, referenceImageBase64 = null, options = {}) => {
  const startTime = Date.now();
  const influencerDescription = options.influencerDescription || '';

  try {
    if (isMockOpenAIEnabled()) {
      console.log(`\n[IMAGE GENERATION] MOCK_OPENAI enabled — returning mock image`);
      const duration = Date.now() - startTime;
      appendToLogFile('image-model.log', formatLogEntry('IMAGE GENERATION (MOCK)', {
        timestamp: new Date().toISOString(),
        model: 'mock',
        influencer_description: (influencerDescription || '').trim().slice(0, 500),
        prompt_sent_to_image_model: (prompt || '').slice(0, 1000),
        has_reference_image: String(!!(referenceImageBase64 && referenceImageBase64.length > 0)),
        mode: 'generate',
        duration_ms: String(duration),
        success: 'true',
      }));
      return {
        imageBase64: MOCK_IMAGE_BASE64,
        imageUrl: `data:image/png;base64,${MOCK_IMAGE_BASE64}`,
      };
    }

    console.log(`\n[IMAGE GENERATION] Starting image generation...`);
    console.log(`[IMAGE GENERATION] Prompt: "${prompt.substring(0, 100)}${prompt.length > 100 ? '...' : ''}"`);
    console.log(`[IMAGE GENERATION] Reference image: ${referenceImageBase64 ? 'yes' : 'no'}`);

    const imageModel = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-1.5';

    if (referenceImageBase64 && referenceImageBase64.length > 0) {
      const rawBase64 = normalizeBase64Image(referenceImageBase64) || referenceImageBase64.trim();
      if (!rawBase64) {
        console.warn(`[IMAGE GENERATION] Reference image base64 empty after normalize, skipping edit`);
      } else {
        try {
          const imageBuffer = Buffer.from(rawBase64, 'base64');
          if (imageBuffer.length === 0) {
            throw new Error('Decoded image buffer is empty');
          }
          // API expects a File with explicit MIME type; use formdata-node File (Node may not have global File)
          const isPng = rawBase64.slice(0, 12).includes('iVBORw') || imageBuffer[0] === 0x89;
          const mimeType = isPng ? 'image/png' : 'image/jpeg';
          const fileName = isPng ? 'reference.png' : 'reference.jpg';
          const imageFile = new File([imageBuffer], fileName, { type: mimeType });
          const response = await getOpenAIClient().images.edit({
            image: imageFile,
            prompt: prompt,
            model: imageModel,
            n: 1,
            input_fidelity: 'high', // preserve reference identity/style in output
          });
          const first = response.data && response.data[0];
          if (!first) throw new Error('No image data in edit response');
          const imageBase64 = first.b64_json;
          const imageUrlFromApi = first.url;
          let imageUrl;
          let base64ForStorage = '';
          if (imageBase64) {
            imageUrl = `data:image/png;base64,${imageBase64}`;
            base64ForStorage = imageBase64;
          } else if (imageUrlFromApi) {
            imageUrl = imageUrlFromApi;
          } else {
            throw new Error('No b64_json or url in edit response');
          }
          const duration = Date.now() - startTime;
          console.log(`[IMAGE GENERATION] ✅ Success! (edit with user photo) Time: ${duration}ms`);
          appendToLogFile('image-model.log', formatLogEntry('IMAGE GENERATION (EDIT)', {
            timestamp: new Date().toISOString(),
            model: imageModel,
            influencer_description: (influencerDescription || '').trim().slice(0, 500),
            prompt_sent_to_image_model: (prompt || '').slice(0, 1000),
            has_reference_image: 'true',
            mode: 'edit',
            duration_ms: String(duration),
            success: 'true',
          }));
          return { imageBase64: base64ForStorage, imageUrl };
        } catch (editErr) {
          const errMsg = editErr?.message || String(editErr);
          const errStatus = editErr?.status ?? editErr?.response?.status;
          const errData = editErr?.error ?? editErr?.response?.data;
          console.warn(`[IMAGE GENERATION] Edit with reference image failed (${errMsg}), falling back to text-only generation`);
          if (errStatus || errData) {
            console.warn(`[IMAGE GENERATION] Edit error details: status=${errStatus}`, errData ? JSON.stringify(errData).slice(0, 300) : '');
          }
          // Fall through to text-to-image below
        }
      }
    }

    // Text-to-image only (no user photo)
    const response = await getOpenAIClient().images.generate({
      model: imageModel,
      prompt: prompt,
    });

    const first = response.data && response.data[0];
    if (!first) {
      throw new Error('No image data in response');
    }

    // Prefer b64_json; some models return url instead
    const imageBase64 = first.b64_json;
    const imageUrlFromApi = first.url;
    let imageUrl;
    let base64ForStorage = '';

    if (imageBase64) {
      imageUrl = `data:image/png;base64,${imageBase64}`;
      base64ForStorage = imageBase64;
    } else if (imageUrlFromApi) {
      imageUrl = imageUrlFromApi;
      // Store URL in base64 column for compatibility (frontend can use image_url from DB)
    } else {
      throw new Error('No b64_json or url in response from image model');
    }

    const duration = Date.now() - startTime;
    if (base64ForStorage) {
      const sizeKB = (Buffer.from(base64ForStorage, 'base64').length / 1024).toFixed(2);
      console.log(`[IMAGE GENERATION] Image size: ${sizeKB} KB`);
    }
    console.log(`[IMAGE GENERATION] ✅ Success! Image generated`);
    console.log(`[IMAGE GENERATION] Time taken: ${duration}ms`);

    appendToLogFile('image-model.log', formatLogEntry('IMAGE GENERATION', {
      timestamp: new Date().toISOString(),
      model: imageModel,
      influencer_description: (influencerDescription || '').trim().slice(0, 500),
      prompt_sent_to_image_model: (prompt || '').slice(0, 1000),
      has_reference_image: String(!!(referenceImageBase64 && referenceImageBase64.length > 0)),
      mode: 'generate',
      duration_ms: String(duration),
      success: 'true',
    }));

    return {
      imageBase64: base64ForStorage,
      imageUrl,
    };
  } catch (error) {
    const duration = Date.now() - startTime;
    appendToLogFile('image-model.log', formatLogEntry('IMAGE GENERATION (ERROR)', {
      timestamp: new Date().toISOString(),
      model: process.env.OPENAI_IMAGE_MODEL || 'gpt-image-1.5',
      influencer_description: (influencerDescription || '').trim().slice(0, 500),
      prompt_sent_to_image_model: (prompt || '').slice(0, 1000),
      has_reference_image: String(!!(referenceImageBase64 && referenceImageBase64.length > 0)),
      duration_ms: String(duration),
      success: 'false',
      error: (error && error.message) || String(error),
    }));
    const isVerificationError = error.status === 403 && 
      (error.message.includes('organization must be verified') || 
       error.message.includes('verified'));
    
    console.error(`[IMAGE GENERATION] ❌ Error after ${duration}ms`);
    console.error(`[IMAGE GENERATION] Error message: ${error.message}`);
    
    if (isVerificationError) {
      console.error(`\n${'='.repeat(80)}`);
      console.error(`[IMAGE GENERATION] ⚠️ ORGANIZATION VERIFICATION REQUIRED`);
      console.error(`${'='.repeat(80)}`);
      console.error(`\nThe gpt-image-1.5 model requires your OpenAI organization to be verified.`);
      console.error(`\nTroubleshooting Steps:`);
      console.error(`1. Verify your organization at: https://platform.openai.com/settings/organization/general`);
      console.error(`2. Click "Verify Organization" and complete the verification process`);
      console.error(`3. Wait 30 minutes for verification to propagate (can take up to 30 minutes)`);
      console.error(`4. Ensure your API key belongs to the verified organization`);
      console.error(`5. Restart the server after verification propagates`);
      console.error(`\nNote: Verification status can take up to 30 minutes to update after completion.`);
      console.error(`If you just verified, please wait and try again.`);
      console.error(`${'='.repeat(80)}\n`);
      
      throw new Error(
        `Organization verification required for gpt-image-1.5. ` +
        `Please verify your organization at https://platform.openai.com/settings/organization/general ` +
        `and wait up to 30 minutes for verification to propagate. ` +
        `Error: ${error.message}`
      );
    } else {
      console.error(`[IMAGE GENERATION] Error details:`, error);
      throw new Error(`Failed to generate image with gpt-image-1.5: ${error.message}`);
    }
  }
};

/**
 * Download image and convert to base64 (for storage)
 */
export const downloadImageAsBase64 = async (imageUrl) => {
  const startTime = Date.now();
  try {
    console.log(`[IMAGE DOWNLOAD] Downloading image from URL...`);
    const response = await fetch(imageUrl);
    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const base64 = buffer.toString('base64');
    const duration = Date.now() - startTime;
    const sizeKB = (buffer.length / 1024).toFixed(2);
    
    console.log(`[IMAGE DOWNLOAD] ✅ Success! Image downloaded and converted to base64`);
    console.log(`[IMAGE DOWNLOAD] Image size: ${sizeKB} KB`);
    console.log(`[IMAGE DOWNLOAD] Base64 length: ${base64.length} characters`);
    console.log(`[IMAGE DOWNLOAD] Time taken: ${duration}ms`);
    
    return base64;
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`[IMAGE DOWNLOAD] ❌ Error after ${duration}ms:`, error.message);
    throw new Error('Failed to download image');
  }
};

/**
 * Analyze uploaded image using OpenAI Vision API and generate description
 */
export const analyzeBaseImage = async (imageBase64) => {
  const startTime = Date.now();
  try {
    if (isMockOpenAIEnabled()) {
      console.log(`\n[IMAGE ANALYSIS] MOCK_OPENAI enabled — returning mock description`);
      return 'Mock image description: simple placeholder image used for local development testing.';
    }

    console.log(`\n[IMAGE ANALYSIS] Starting image analysis with OpenAI Vision...`);
    
    const response = await getOpenAIClient().chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `Analyze this image and provide a detailed visual description focusing on the artistic and stylistic elements. Describe:
- Visual style and aesthetic (e.g., "portrait style with warm lighting")
- Color palette and tones
- Composition and framing
- Clothing style and fashion elements visible
- Hair styling and color visible in the image
- Accessories and details visible
- Overall mood and atmosphere
- Any distinctive visual characteristics

Frame this as a visual description for artistic reference that can be used to create similar styled images. Be specific about visual elements, colors, styles, and composition. Focus on observable visual details rather than personal attributes.`,
            },
            {
              type: 'image_url',
              image_url: {
                url: `data:image/jpeg;base64,${imageBase64}`,
              },
            },
          ],
        },
      ],
      max_tokens: 500,
    });

    let description = response.choices[0].message.content.trim();
    const duration = Date.now() - startTime;
    
    // Check if OpenAI refused to generate description
    if (description.toLowerCase().includes("i'm sorry") || 
        description.toLowerCase().includes("i can't") || 
        description.toLowerCase().includes("cannot") ||
        description.toLowerCase().includes("unable to")) {
      console.warn(`[IMAGE ANALYSIS] ⚠️ OpenAI refused to generate description. Using fallback approach...`);
      
      // Try alternative prompt that focuses on visual elements only
      try {
        const altResponse = await getOpenAIClient().chat.completions.create({
          model: 'gpt-4o',
          messages: [
            {
              role: 'user',
              content: [
                {
                  type: 'text',
                  text: `Describe the visual elements, colors, styling, and composition of this image in detail. Focus on what you can see: colors, clothing style, hair styling, accessories, lighting, and overall aesthetic. This is for creating similar visual styles in generated images.`,
                },
                {
                  type: 'image_url',
                  image_url: {
                    url: `data:image/jpeg;base64,${imageBase64}`,
                  },
                },
              ],
            },
          ],
          max_tokens: 500,
        });
        description = altResponse.choices[0].message.content.trim();
        console.log(`[IMAGE ANALYSIS] ✅ Fallback description generated`);
      } catch (altError) {
        console.error(`[IMAGE ANALYSIS] Fallback also failed:`, altError.message);
        throw new Error('Unable to generate image description due to content policy restrictions');
      }
    }
    
    console.log(`\n${'='.repeat(80)}`);
    console.log(`[IMAGE ANALYSIS] ✅ SUCCESS! Generated description`);
    console.log(`${'='.repeat(80)}`);
    console.log(`\n📸 IMAGE ANALYSIS RESULT:`);
    console.log(`─`.repeat(80));
    console.log(description);
    console.log(`─`.repeat(80));
    console.log(`\n📊 Statistics:`);
    console.log(`   - Description length: ${description.length} characters`);
    console.log(`   - Time taken: ${duration}ms`);
    console.log(`   - Tokens used: ${response.usage?.total_tokens || 'N/A'}`);
    console.log(`${'='.repeat(80)}\n`);
    
    return description;
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`[IMAGE ANALYSIS] ❌ Error after ${duration}ms:`, error.message);
    console.error(`[IMAGE ANALYSIS] Error details:`, error);
    throw new Error('Failed to analyze image');
  }
};

