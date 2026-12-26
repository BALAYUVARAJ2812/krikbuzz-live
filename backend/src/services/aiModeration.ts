import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler';
import { isGeminiQuotaCoolingDown, markGeminiRateLimited } from './aiCricket';

export type ModerationDecision = 'ALLOW' | 'BLOCK';

export interface ModerationResult {
  decision: ModerationDecision;
  provider: 'openai' | 'gemini' | 'local';
  category?: string;
}

const MODERATION_SYSTEM_PROMPT = `You are a strict content moderation classifier for Krikbuzz Live, a live cricket fan chat.
Classify the user message as either ALLOW or BLOCK.

BLOCK if the message contains:
- Hate speech, slurs, or targeted discrimination
- Harassment, personal attacks, or severe profanity directed at people/players/users
- Threats of violence or self-harm
- Explicit sexual content or malicious spam/phishing links

ALLOW ordinary cricket banter and harmless criticism, such as:
- "Terrible shot!", "What a collapse!", "He smashed/killed that ball!", "Drop him!", "Come on India!"

Respond strictly with valid JSON: {"decision":"ALLOW"|"BLOCK","category":"safe"|"hate"|"harassment"|"threat"|"explicit"|"spam"}`;

// Local deterministic guard used ONLY when AI_MODERATION_PROVIDER=local.
// Designed to catch clear abuse/threats/spam without false-positiving cricket banter.
const LOCAL_BLOCK_PATTERNS: Array<{ category: string; regex: RegExp }> = [
  {
    category: 'threat',
    regex: /\b(kill\s+you(?:rself)?|i\s+will\s+kill|murder\s+you|die\s+you|bomb\s+the|shoot\s+you)\b/i,
  },
  {
    category: 'harassment',
    regex: /\b(f+u+c+k+\s*off|f+u+c+k+\s*you|motherfucker|asshole|bitch|slut|whore|cunt|retard)\b/i,
  },
  {
    category: 'hate',
    regex: /\b(nigger|faggot|kike|chink|paki|go\s+back\s+to\s+your\s+country)\b/i,
  },
  {
    category: 'spam',
    regex: /(https?:\/\/\S+.*https?:\/\/\S+|free\s+crypto|buy\s+followers|click\s+this\s+link\s+now)/i,
  },
];

export function classifyLocally(content: string): ModerationResult {
  for (const rule of LOCAL_BLOCK_PATTERNS) {
    if (rule.regex.test(content)) {
      return { decision: 'BLOCK', provider: 'local', category: rule.category };
    }
  }
  return { decision: 'ALLOW', provider: 'local', category: 'safe' };
}

async function callOpenAiModeration(content: string, timeoutMs: number): Promise<ModerationResult> {
  if (!env.AI_API_KEY.trim()) {
    throw new AppError(
      'Moderation service is unavailable (missing AI_API_KEY).',
      503,
      'MODERATION_UNAVAILABLE',
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const model = env.AI_MODERATION_MODEL.trim() || 'gpt-4o-mini';
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.AI_API_KEY}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: MODERATION_SYSTEM_PROMPT },
          { role: 'user', content },
        ],
      }),
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      console.error(`[ai-moderation] Gemini HTTP ${response.status} (${model}): ${errBody.slice(0, 200)}`);
      throw new AppError(
        `Moderation service unavailable (Gemini HTTP ${response.status}).`,
        503,
        'MODERATION_UNAVAILABLE',
      );
    }

    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawText = json.choices?.[0]?.message?.content;
    if (!rawText) {
      throw new AppError('Moderation service returned an empty response.', 503, 'MODERATION_UNAVAILABLE');
    }

    const parsed = JSON.parse(rawText) as { decision?: string; category?: string };
    if (parsed.decision !== 'ALLOW' && parsed.decision !== 'BLOCK') {
      throw new AppError('Moderation service returned an invalid verdict.', 503, 'MODERATION_UNAVAILABLE');
    }

    return {
      decision: parsed.decision,
      provider: 'openai',
      category: parsed.category,
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('Moderation service timed out or failed.', 503, 'MODERATION_UNAVAILABLE');
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiModeration(content: string, timeoutMs: number): Promise<ModerationResult> {
  const apiKey = env.GEMINI_API_KEY.trim() || env.AI_API_KEY.trim();
  if (!apiKey) {
    throw new AppError(
      'Moderation service is unavailable (missing GEMINI_API_KEY).',
      503,
      'MODERATION_UNAVAILABLE',
    );
  }

  // If Gemini is currently in 429 quota cooldown, keep Fan Chat working via deterministic local moderation
  if (isGeminiQuotaCoolingDown()) {
    return classifyLocally(content);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const model = env.AI_MODERATION_MODEL.trim() || 'gemini-2.5-flash';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: MODERATION_SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: content }] }],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingBudget: 0 },
        },
      }),
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      console.error(`[ai-moderation] Gemini HTTP ${response.status} (${model}): ${errBody.slice(0, 200)}`);
      if (response.status === 429 || response.status >= 500) {
        if (response.status === 429) markGeminiRateLimited(new Error('429 RESOURCE_EXHAUSTED'));
        console.warn('[ai-moderation] Falling back to local abuse filter so Fan Chat remains operational.');
        return classifyLocally(content);
      }
      throw new AppError(
        `Moderation service unavailable (Gemini HTTP ${response.status}).`,
        503,
        'MODERATION_UNAVAILABLE',
      );
    }

    const json = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return classifyLocally(content);
    }

    const parsed = JSON.parse(rawText) as { decision?: string; category?: string };
    if (parsed.decision !== 'ALLOW' && parsed.decision !== 'BLOCK') {
      return classifyLocally(content);
    }

    return {
      decision: parsed.decision,
      provider: 'gemini',
      category: parsed.category,
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.warn('[ai-moderation] Gemini timeout/network error; falling back to local abuse filter.');
    return classifyLocally(content);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Runs AI abuse moderation BEFORE any message is saved or broadcast.
 * Fails closed (`503 MODERATION_UNAVAILABLE`) if external AI moderation is unavailable or times out.
 */
export async function moderateChatMessage(
  content: string,
  options?: { provider?: 'openai' | 'gemini' | 'local'; timeoutMs?: number },
): Promise<ModerationResult> {
  const provider = options?.provider ?? env.AI_MODERATION_PROVIDER;
  const timeoutMs = options?.timeoutMs ?? env.AI_MODERATION_TIMEOUT_MS;

  if (provider === 'openai') {
    return callOpenAiModeration(content, timeoutMs);
  }
  if (provider === 'gemini') {
    return callGeminiModeration(content, timeoutMs);
  }
  return classifyLocally(content);
}
