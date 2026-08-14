/**
 * Test Google AI Studio Gemini API Key
 */

import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

async function verifyGeminiKey() {
  const apiKey = process.env.GEMINI_API_KEY;
  console.log(`Verifying Gemini API Key: ${apiKey?.slice(0, 10)}...`);

  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
    const data = await res.json();

    if (res.ok && data.models) {
      console.log('✅ GEMINI API KEY IS 100% VALID & AUTHENTICATED!');
      console.log(`Found ${data.models.length} available models on your Google AI account.`);

      // Test generating content
      const genRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'Respond with 4 words: Hunter AI Verification Online.' }] }],
        }),
      });

      const genData = await genRes.json();
      if (genRes.ok) {
        console.log('Generation Output:', genData.candidates[0]?.content?.parts[0]?.text?.trim());
        process.exit(0);
      } else {
        console.log('Note on generation model:', genData.error?.message);
        process.exit(0);
      }
    } else {
      console.error('❌ API Key verification failed:', data);
      process.exit(1);
    }
  } catch (err) {
    console.error('❌ Network error:', err);
    process.exit(1);
  }
}

verifyGeminiKey();
