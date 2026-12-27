import { GoogleGenAI } from '@google/genai';

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
  : null;

const MODEL = 'gemini-3.5-flash-lite';

export async function generateCommentary(ball) {
  if (!ai) {
    if (ball.is_wicket) return `WICKET! ${ball.bowler} gets ${ball.batter}!`;
    if (ball.runs === 6) return `MASSIVE SIX from ${ball.batter} off ${ball.bowler}!`;
    if (ball.runs === 4) return `CRACKING FOUR by ${ball.batter}!`;
    return `${ball.bowler} to ${ball.batter}, ${ball.runs + ball.extras} run(s).`;
  }

  const prompt = `Write ONE short, punchy cricket commentary line (max 18 words) using ONLY this ball data. Do not invent facts:
Batter: ${ball.batter}, Bowler: ${ball.bowler}, Runs: ${ball.runs}, Extras: ${ball.extras}, Legal: ${ball.is_legal}, Wicket: ${ball.is_wicket} (${ball.wicket_type || 'none'}).`;

  const res = await ai.models.generateContent({ model: MODEL, contents: prompt });
  return res.text.trim();
}

export async function moderateChatMessage(text) {
  // Fast deterministic fallback blocklist
  const badWords = ['idiot', 'hate', 'slur', 'abuse', 'stupid', 'kill'];
  if (badWords.some((w) => text.toLowerCase().includes(w))) {
    return { allowed: false, reason: 'Inappropriate language detected' };
  }
  if (!ai) return { allowed: true };

  const prompt = `Classify this live cricket chat message as ALLOWED or BLOCKED (block hate speech, harassment, slurs, or abusive language). Reply with strictly one word: ALLOWED or BLOCKED.\nMessage: "${text}"`;
  const res = await ai.models.generateContent({ model: MODEL, contents: prompt });
  const verdict = res.text.trim().toUpperCase();
  return {
    allowed: !verdict.includes('BLOCKED'),
    reason: verdict.includes('BLOCKED') ? 'Message blocked by AI moderation' : null,
  };
}

export async function askMatchAI(question, structuredStats) {
  if (!ai) {
    return `Based on stored data: ${JSON.stringify(structuredStats.summary)}`;
  }

  const prompt = `You are Krikbuzz Live's match analyst.
STRICT RULES:
1. Answer ONLY using the JSON MATCH DATA provided below.
2. NEVER invent a number, player, or event.
3. If the data cannot answer the question, explicitly reply: "I don't have enough data from this match to answer that."

MATCH DATA:
${JSON.stringify(structuredStats)}

QUESTION: ${question}`;

  const res = await ai.models.generateContent({ model: MODEL, contents: prompt });
  return res.text.trim();
}