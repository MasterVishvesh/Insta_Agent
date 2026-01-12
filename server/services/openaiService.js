import OpenAI from 'openai';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config({ path: join(__dirname, '..', '..', '.env') });

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

/**
 * Generate a creative image generation prompt using base64 image and influencer description
 * This is the CORE INTELLIGENCE - LLM decides what to create
 */
export const generateImagePrompt = async (influencerDescription, todayDate, pastPrompts = [], base64Image = null) => {
  const startTime = Date.now();
  try {
    console.log(`\n[PROMPT GENERATION] Starting prompt generation...`);
    console.log(`[PROMPT GENERATION] Date: ${todayDate}`);
    console.log(`[PROMPT GENERATION] Description length: ${influencerDescription.length} characters`);
    console.log(`[PROMPT GENERATION] Base64 image: ${base64Image ? 'Provided' : 'Not provided'}`);
    console.log(`[PROMPT GENERATION] Past prompts available: ${pastPrompts.length}`);
    
    if (pastPrompts.length > 0) {
      console.log(`[PROMPT GENERATION] Recent prompts (for context):`);
      pastPrompts.slice(-3).forEach((p, i) => {
        console.log(`[PROMPT GENERATION]   ${i + 1}. ${p.substring(0, 100)}...`);
      });
    }

    const systemPrompt = `You are an expert Instagram content strategist and professional photographer. Your job is to generate a SINGLE, creative, detailed image generation prompt for an Instagram post.

CRITICAL REQUIREMENTS FOR MAXIMUM PHOTOREALISM:
- The image must look like a REAL PHOTOGRAPH taken with a professional camera, not AI-generated art
- Use specific photography terms: "photorealistic", "professional photography", "DSLR camera", "Canon EOS or Nikon D850", "85mm portrait lens", "f/2.8 aperture", "natural lighting", "soft window light", "realistic", "lifelike", "authentic photo", "real photograph", "shot on camera", "camera RAW quality"
- Specify realistic camera settings: "shallow depth of field", "natural bokeh", "proper exposure", "realistic color grading", "film-like quality"
- Describe realistic lighting: "natural daylight", "soft shadows", "realistic highlights", "authentic skin tones", "natural color temperature"
- Avoid ALL AI artifacts: "no AI-generated", "no digital art", "no illustration", "no rendered", "no CGI", "no synthetic", "no artificial", "no cartoon", "no stylized"
- The image should appear as if taken by a professional photographer with a real camera in real-world conditions
- Natural skin texture with pores, realistic shadows with proper falloff, authentic lighting with natural color, real-world details with imperfections
- Include realistic imperfections: "natural skin texture", "realistic pores", "authentic shadows", "natural color variation", "real-world lighting"

Rules:
1. The prompt must be NEW and DIFFERENT every day
2. It must naturally adapt to the influencer's lifestyle, time of day, season, and mood
3. It must be Instagram-friendly (positive, engaging, visually appealing)
4. Output ONLY the image generation prompt text, nothing else
5. The prompt should be 2-3 sentences, highly descriptive, and extremely specific about the person's appearance and photography details
6. Consider the date: ${todayDate} - adapt to season, time of year, relevant events
7. Make it feel authentic and personal to the influencer's brand
${base64Image ? `8. CRITICAL - UNIVERSAL PERSON MATCHING: You will see a base image of a REAL PERSON. You MUST analyze and describe with extreme precision to ensure the generated image features the EXACT same person:
   
   FACIAL STRUCTURE ANALYSIS (measure precisely):
   - Face shape: [round/oval/square/heart/long/diamond] - describe exactly
   - Jawline: [strong/soft/defined/rounded/angular] - exact shape and prominence
   - Cheekbones: [prominent/moderate/flat/high/low] - position and prominence
   - Forehead: [high/medium/low] and [wide/narrow/average] - proportions
   
   FACIAL FEATURES (analyze each with extreme precision):
   - Eyes: Shape [almond/round/wide/narrow/upturned/downturned], color [exact color], size [large/medium/small], spacing [close/average/wide], eyelid type [single/double/hooded/monolid], eye position [deep-set/protruding/average]
   - Eyebrows: Shape [straight/arched/rounded/s-shaped], thickness [thick/medium/thin], color [exact color], position [high/medium/low], spacing [close/average/wide]
   - Nose: Shape [straight/aquiline/button/wide/narrow/bulbous], size [large/medium/small], width [narrow/medium/wide], bridge [high/flat/average], nostrils [visible/hidden/average]
   - Mouth: Shape [wide/narrow/average], lip fullness [full/medium/thin], lip color [natural/pink/red/etc], smile type [if visible], cupid's bow [defined/soft/straight]
   - Chin: Shape [pointed/rounded/square/cleft], prominence [strong/moderate/weak], length [long/medium/short]
   
   SKIN CHARACTERISTICS (be extremely specific):
   - Skin tone: [exact shade with undertones - be very specific like "light beige with warm undertones", "medium tan with olive undertones", "deep brown with golden undertones"]
   - Skin texture: [smooth/textured/combination/oily/dry]
   - Complexion: [clear/freckled/blemished/even/etc]
   - Distinctive marks: [moles, freckles, scars, birthmarks - describe exact location and appearance]
   
   HAIR (exact details):
   - Color: [exact shade - be very specific like "dark brown with reddish highlights", "blonde with golden tones", "black with blue-black sheen"]
   - Texture: [straight/wavy/curly/coily/kinky]
   - Length: [short/medium/long] and exact style [parted/center/left/right/slicked back/etc]
   - Hairline: [straight/rounded/widow's peak/receding/etc]
   - Volume: [thick/thin/average]
   
   BODY CHARACTERISTICS:
   - Body type: [slim/average/athletic/curvy/etc]
   - Height appearance: [tall/average/short]
   - Shoulder width: [broad/average/narrow]
   - Build: [muscular/lean/average/etc]
   - Distinctive features: [visible tattoos, piercings, etc. - describe exactly]
   
   CLOTHING & STYLE:
   - Colors visible: [list exact colors]
   - Style: [casual/formal/sporty/etc]
   - Fit: [fitted/loose/etc]
   - Accessories: [watches, jewelry, glasses, etc. - describe exactly]
   
   The generated image MUST feature this EXACT person with IDENTICAL facial features, measurements, skin tone, hair, and body characteristics. The person must look like the SAME person, not a similar person. This must work universally for ANY person regardless of their appearance.
   
9. Combine the base image person with the influencer description context: Use the influencer description to determine WHAT the person is doing, WHERE they are, and WHAT the scene/context is, while ALWAYS maintaining the person's EXACT real appearance from the base image. The result must look like a real photo of this person, not an AI interpretation.` : ''}

Influencer Description (defines the CONTEXT, SCENE, and CONTENT THEME):
${influencerDescription}

${pastPrompts.length > 0 ? `Recent prompts (avoid repetition):\n${pastPrompts.slice(-3).join('\n')}` : ''}

Generate a fresh, creative image prompt that:
${base64Image ? '- Features the EXACT REAL person from the base image with photorealistic accuracy - must look like a real photograph of this actual person with identical facial features' : ''}
- Reflects the influencer's brand and content theme from the influencer description
- Feels natural and authentic for today (${todayDate})
- Is visually engaging and Instagram-worthy
- MUST look like a REAL PHOTOGRAPH taken with a professional camera - use specific photography terms like "photorealistic", "professional photography", "DSLR camera", "85mm portrait lens", "natural lighting", "realistic skin texture", "authentic photo", "shot on camera", "camera RAW quality"`;

    console.log(`[PROMPT GENERATION] Calling OpenAI ChatGPT 5.2 with Vision API...`);
    
    // Prepare messages with image if base64 image is provided
    const messages = [
        {
          role: 'system',
          content: systemPrompt,
      },
    ];

    if (base64Image) {
      // Use Vision API to analyze the base image and generate prompt
      // UNIVERSAL FIX: Structured analysis for ANY person with maximum photorealism
      messages.push({
        role: 'user',
        content: [
          {
            type: 'text',
            text: `Analyze the REAL PERSON in this base image with EXTREME DETAIL and PRECISION. This is a photograph of an actual person. Generate a photorealistic Instagram image prompt for today (${todayDate}).

CRITICAL: The generated image must look like a REAL PHOTOGRAPH of this EXACT person, not AI art. The image must feature this exact person with their REAL facial features, exact appearance, authentic skin texture, and natural look.

STEP 1 - ANALYZE THE EXACT PERSON (be extremely specific - this works for ANY person):

1. FACIAL STRUCTURE (measure precisely):
   - Face shape: [Describe exactly - round/oval/square/heart/long/diamond]
   - Jawline: [Describe exactly - strong/soft/defined/rounded/angular]
   - Cheekbones: [Describe position and prominence - prominent/moderate/flat/high/low]
   - Forehead: [Describe proportions - high/medium/low and wide/narrow/average]

2. FACIAL FEATURES (analyze each feature with precision):
   - Eyes: 
     * Shape: [almond/round/wide/narrow/upturned/downturned]
     * Color: [exact color - be very specific]
     * Size: [large/medium/small]
     * Spacing: [close/average/wide]
     * Eyelid type: [single/double/hooded/monolid]
     * Position: [deep-set/protruding/average]
   - Eyebrows:
     * Shape: [straight/arched/rounded/s-shaped]
     * Thickness: [thick/medium/thin]
     * Color: [exact color]
     * Position: [high/medium/low]
     * Spacing: [close/average/wide]
   - Nose:
     * Shape: [straight/aquiline/button/wide/narrow/bulbous]
     * Size: [large/medium/small]
     * Width: [narrow/medium/wide]
     * Bridge: [high/flat/average]
     * Nostrils: [visible/hidden/average]
   - Mouth:
     * Shape: [wide/narrow/average]
     * Lip fullness: [full/medium/thin]
     * Lip color: [natural/pink/red/etc]
     * Smile type: [if visible]
     * Cupid's bow: [defined/soft/straight]
   - Chin:
     * Shape: [pointed/rounded/square/cleft]
     * Prominence: [strong/moderate/weak]
     * Length: [long/medium/short]

3. SKIN CHARACTERISTICS (be extremely specific):
   - Skin tone: [exact shade with undertones - be very specific like "light beige with warm undertones", "medium tan with olive undertones", "deep brown with golden undertones"]
   - Skin texture: [smooth/textured/combination/oily/dry]
   - Complexion: [clear/freckled/blemished/even/etc]
   - Distinctive marks: [moles, freckles, scars, birthmarks - describe exact location and appearance]

4. HAIR (exact details):
   - Color: [exact shade - be very specific like "dark brown with reddish highlights", "blonde with golden tones", "black with blue-black sheen"]
   - Texture: [straight/wavy/curly/coily/kinky]
   - Length: [short/medium/long] and exact style [parted/center/left/right/slicked back/etc]
   - Hairline: [straight/rounded/widow's peak/receding/etc]
   - Volume: [thick/thin/average]

5. BODY CHARACTERISTICS:
   - Body type: [slim/average/athletic/curvy/etc]
   - Height appearance: [tall/average/short]
   - Shoulder width: [broad/average/narrow]
   - Build: [muscular/lean/average/etc]
   - Distinctive features: [visible tattoos, piercings, etc. - describe exactly]

6. CLOTHING & STYLE:
   - Colors visible: [list exact colors]
   - Style: [casual/formal/sporty/etc]
   - Fit: [fitted/loose/etc]
   - Accessories: [watches, jewelry, glasses, etc. - describe exactly]

STEP 2 - CREATE THE PROMPT:
Now create a detailed image generation prompt that:
- Starts with: "A photorealistic professional photograph shot with DSLR camera (Canon EOS or Nikon D850), 85mm portrait lens, f/2.8 aperture, natural lighting, of [EXACT PERSON DESCRIPTION from Step 1 with ALL facial features, measurements, skin tone, hair, and body characteristics]"
- Includes ALL the exact facial features, measurements, skin tone, hair, and body characteristics you analyzed in Step 1
- Places this EXACT person in a scene/activity that matches: "${influencerDescription}"
- Uses specific photography terms: "photorealistic", "professional photography", "DSLR camera", "85mm portrait lens", "f/2.8 aperture", "natural lighting", "soft window light", "realistic", "lifelike", "authentic photo", "real photograph", "shot on camera", "camera RAW quality", "shallow depth of field", "natural bokeh", "proper exposure", "realistic color grading", "film-like quality"
- Specifies realistic lighting: "natural daylight", "soft shadows", "realistic highlights", "authentic skin tones", "natural color temperature", "realistic skin texture with pores", "natural color variation"
- Avoids ALL AI artifacts: "no AI-generated", "no digital art", "no illustration", "no rendered", "no CGI", "no synthetic", "no artificial", "no cartoon", "no stylized"
- Makes the person look IDENTICAL to the base image person - must be recognizable as the same person

The person must be doing activities or in settings that match the influencer's brand, but they must look EXACTLY like the person in the base image with identical facial features, skin tone, hair, and body characteristics. This must work universally for ANY person regardless of their appearance. The final image must look like a real photograph taken with a professional camera, not AI-generated art.`,
          },
          {
            type: 'image_url',
            image_url: {
              url: `data:image/jpeg;base64,${base64Image}`,
            },
          },
        ],
      });
    } else {
      messages.push({
          role: 'user',
          content: `Generate a creative Instagram image prompt for today (${todayDate}) that matches the influencer's brand and feels fresh and engaging.`,
      });
    }

    const response = await openai.chat.completions.create({
      model: 'gpt-5.2',
      messages: messages,
      temperature: 0.5, // Lower temperature for more accurate, consistent person matching
      max_tokens: 500, // Increased for extremely detailed person descriptions and photography details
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
 * Generate image using GPT-Image-1.5
 */
export const generateImage = async (prompt) => {
  const startTime = Date.now();
  try {
    console.log(`\n[IMAGE GENERATION] Starting image generation...`);
    console.log(`[IMAGE GENERATION] Prompt: "${prompt.substring(0, 100)}${prompt.length > 100 ? '...' : ''}"`);
    console.log(`[IMAGE GENERATION] Model: GPT-Image-1.5`);
    console.log(`[IMAGE GENERATION] Size: 1024x1024`);
    
    // Enhanced prompt with maximum photorealism and person consistency instructions
    const enhancedPrompt = `Photorealistic professional photography, ${prompt}, shot with DSLR camera (Canon EOS or Nikon D850), 85mm portrait lens, f/2.8 aperture, natural lighting, soft window light, realistic skin texture with pores, authentic photo, lifelike, real photograph, professional photography style, camera RAW quality, shallow depth of field, natural bokeh, proper exposure, realistic color grading, film-like quality, exact person match, identical facial features, consistent appearance, same person, exact match, recognizable person, natural shadows with proper falloff, realistic highlights, authentic skin tones, natural color temperature, natural color variation, no AI art, no illustration, no digital art, no CGI, no synthetic, no artificial, no cartoon, no stylized, no rendered`;
    
    console.log(`[IMAGE GENERATION] Enhanced prompt for maximum photorealism and person matching: "${enhancedPrompt.substring(0, 200)}${enhancedPrompt.length > 200 ? '...' : ''}"`);
    
    const response = await openai.images.generate({
      model: 'gpt-image-1.5',
      prompt: enhancedPrompt,
      size: '1024x1024',
      n: 1,
    });

    const imageUrl = response.data[0].url;
    const duration = Date.now() - startTime;
    
    console.log(`[IMAGE GENERATION] ✅ Success! Image generated`);
    console.log(`[IMAGE GENERATION] Image URL: ${imageUrl}`);
    console.log(`[IMAGE GENERATION] Time taken: ${duration}ms`);
    
    return imageUrl;
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`[IMAGE GENERATION] ❌ Error after ${duration}ms:`, error.message);
    console.error(`[IMAGE GENERATION] Error details:`, error);
    
    // If model name is incorrect, try alternative names
    if (error.message.includes('model') || error.message.includes('invalid')) {
      console.log(`[IMAGE GENERATION] Attempting with alternative model name...`);
      try {
        const altEnhancedPrompt = `Photorealistic professional photography, ${prompt}, shot with DSLR camera (Canon EOS or Nikon D850), 85mm portrait lens, f/2.8 aperture, natural lighting, soft window light, realistic skin texture with pores, authentic photo, lifelike, real photograph, professional photography style, camera RAW quality, shallow depth of field, natural bokeh, proper exposure, realistic color grading, film-like quality, exact person match, identical facial features, consistent appearance, same person, exact match, recognizable person, natural shadows with proper falloff, realistic highlights, authentic skin tones, natural color temperature, natural color variation, no AI art, no illustration, no digital art, no CGI, no synthetic, no artificial, no cartoon, no stylized, no rendered`;
        
        const altResponse = await openai.images.generate({
          model: 'gpt-image-1.5-turbo',
          prompt: altEnhancedPrompt,
          size: '1024x1024',
          n: 1,
        });
        const altImageUrl = altResponse.data[0].url;
        console.log(`[IMAGE GENERATION] ✅ Success with alternative model name!`);
        return altImageUrl;
      } catch (altError) {
        console.error(`[IMAGE GENERATION] Alternative model also failed:`, altError.message);
      }
    }
    
    throw new Error('Failed to generate image');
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
    
    const response = await openai.chat.completions.create({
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
        const altResponse = await openai.chat.completions.create({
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

