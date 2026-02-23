import OpenAI from 'openai';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config({ path: join(__dirname, '..', '..', '.env') });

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
 * Generate a creative image generation prompt for news/informational content
 * This is the CORE INTELLIGENCE - LLM decides what to create
 */
export const generateImagePrompt = async (influencerDescription, todayDate, pastPrompts = []) => {
  const startTime = Date.now();
  try {
    console.log(`\n[PROMPT GENERATION] Starting prompt generation...`);
    console.log(`[PROMPT GENERATION] Date: ${todayDate}`);
    console.log(`[PROMPT GENERATION] Description length: ${influencerDescription.length} characters`);
    console.log(`[PROMPT GENERATION] Past prompts available: ${pastPrompts.length}`);
    
    if (pastPrompts.length > 0) {
      console.log(`[PROMPT GENERATION] Recent prompts (for context):`);
      pastPrompts.slice(-3).forEach((p, i) => {
        console.log(`[PROMPT GENERATION]   ${i + 1}. ${p.substring(0, 100)}...`);
      });
    }

    const systemPrompt = `You are an expert news content strategist and visual designer. Your job is to generate a SINGLE, creative, detailed image generation prompt for an Instagram post focused on news and informational content.

CRITICAL REQUIREMENTS FOR NEWS/INFORMATIONAL CONTENT:
- The image should be visually engaging and suitable for news/informational content
- Focus on current events, trending topics, and informational graphics
- Use professional design elements: infographics, charts, news-style layouts, editorial design
- Consider visual storytelling for news content: headlines, data visualization, news photography style
- Make it Instagram-friendly but informative and newsworthy
- Avoid personal lifestyle photography - focus on news/informational visual content

Rules:
1. The prompt must be NEW and DIFFERENT every day
2. It must naturally adapt to current events, trending topics, and the date: ${todayDate}
3. It must be Instagram-friendly (engaging, shareable, visually appealing)
4. Output ONLY the image generation prompt text, nothing else
5. The prompt should be 2-3 sentences, highly descriptive, and specific about news/informational visual elements
6. Consider the date: ${todayDate} - adapt to current events, season, relevant news topics
7. Make it feel relevant to current events and trending topics
8. Focus on informational graphics, news-style visuals, data visualization, or editorial design rather than lifestyle photography

Content Description (defines the NEWS/INFORMATIONAL THEME):
${influencerDescription}

${pastPrompts.length > 0 ? `Recent prompts (avoid repetition):\n${pastPrompts.slice(-3).join('\n')}` : ''}

Generate a fresh, creative image prompt that:
- Reflects the news/informational content theme from the description
- Incorporates current events and trending topics relevant to today (${todayDate})
- Is visually engaging and suitable for Instagram news/informational content
- Focuses on news-style visuals, infographics, data visualization, or editorial design
- Avoids personal lifestyle photography - prioritize informational and newsworthy visual content`;

    console.log(`[PROMPT GENERATION] Calling OpenAI GPT-5.2...`);
    
    const messages = [
      {
        role: 'system',
        content: systemPrompt,
      },
      {
        role: 'user',
        content: `Generate a creative Instagram image prompt for today (${todayDate}) that focuses on news/informational content related to current events and trending topics, based on the provided description.`,
      },
    ];

    const response = await getOpenAIClient().chat.completions.create({
      model: 'gpt-5.2',
      messages: messages,
      temperature: 0.7, // Slightly higher for more creative news content variations
      max_completion_tokens: 500, // gpt-5.2 requires max_completion_tokens instead of max_tokens
    });

    const prompt = response.choices[0].message.content.trim();
    const duration = Date.now() - startTime;
    
    console.log(`[PROMPT GENERATION] ✅ Success! Generated prompt:`);
    console.log(`[PROMPT GENERATION] "${prompt}"`);
    console.log(`[PROMPT GENERATION] Prompt length: ${prompt.length} characters`);
    console.log(`[PROMPT GENERATION] Time taken: ${duration}ms`);
    console.log(`[PROMPT GENERATION] Tokens used: ${response.usage?.total_tokens || 'N/A'}`);
    
    return prompt;
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`[PROMPT GENERATION] ❌ Error after ${duration}ms:`, error.message);
    console.error(`[PROMPT GENERATION] Error details:`, error);
    throw new Error('Failed to generate image prompt');
  }
};

/**
 * Generate image using GPT-Image-1.5 ONLY
 * Matches usage guide: gpt-image-1.5 returns b64_json directly (no URL, no size parameter)
 */
export const generateImage = async (prompt) => {
  const startTime = Date.now();
  
  try {
    console.log(`\n[IMAGE GENERATION] Starting image generation...`);
    console.log(`[IMAGE GENERATION] Prompt: "${prompt.substring(0, 100)}${prompt.length > 100 ? '...' : ''}"`);
    console.log(`[IMAGE GENERATION] Model: gpt-image-1.5 (ONLY)`);
    console.log(`[IMAGE GENERATION] Note: Using b64_json format (as per usage guide)`);
    
    // Enhanced prompt for news/informational content
    const enhancedPrompt = `Professional news/informational content design, ${prompt}, high quality, Instagram-ready, engaging visual content, clear and readable, professional design, modern editorial style`;
    
    console.log(`[IMAGE GENERATION] Enhanced prompt: "${enhancedPrompt.substring(0, 200)}${enhancedPrompt.length > 200 ? '...' : ''}"`);
    
    // Match usage guide exactly: model + prompt only (no size, no n)
    const response = await getOpenAIClient().images.generate({
      model: 'gpt-image-1.5',
      prompt: enhancedPrompt,
    });

    // gpt-image-1.5 returns b64_json directly (per usage guide)
    const imageBase64 = response.data[0].b64_json;
    
    if (!imageBase64) {
      throw new Error('No b64_json in response from gpt-image-1.5');
    }

    // Create data URL for frontend display
    const imageDataUrl = `data:image/png;base64,${imageBase64}`;
    const duration = Date.now() - startTime;
    const sizeKB = (Buffer.from(imageBase64, 'base64').length / 1024).toFixed(2);
    
    console.log(`[IMAGE GENERATION] ✅ Success! Image generated with gpt-image-1.5`);
    console.log(`[IMAGE GENERATION] Image size: ${sizeKB} KB`);
    console.log(`[IMAGE GENERATION] Base64 length: ${imageBase64.length} characters`);
    console.log(`[IMAGE GENERATION] Time taken: ${duration}ms`);
    
    // Return both base64 and data URL for compatibility
    return {
      imageBase64,
      imageUrl: imageDataUrl, // Data URL for frontend display
    };
  } catch (error) {
    const duration = Date.now() - startTime;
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

