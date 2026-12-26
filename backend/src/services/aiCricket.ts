import { env } from '../config/env';
import type { PersistedBall, PersistedMatch } from '../db/repository';
import { AppError } from '../middleware/errorHandler';
import type { ComputedScoreboard } from './cricketScoring';

export interface InningsHighlight {
  title: string;
  detail: string;
}

export interface AskMatchResult {
  answer: string;
  refused: boolean;
  metricStrip: Array<{ label: string; value: string }>;
  model: string;
  cached?: boolean;
}

export interface GroundedMatchContext {
  matchId: string;
  title: string;
  format: string;
  venue: string | null;
  status: string;
  teamHome: string;
  teamAway: string;
  scoreboard: ComputedScoreboard;
  previousOverBalls: Array<{
    overBall: string;
    batter: string;
    bowler: string;
    runsBatter: number;
    runsExtras: number;
    extraType: string | null;
    isWicket: boolean;
    wicketType: string | null;
  }>;
  boundaries: {
    fours: number;
    sixes: number;
    totalBoundaries: number;
  };
  topRunScorer: { name: string; runs: number; balls: number } | null;
  topWicketTaker: { name: string; wickets: number; runsConceded: number; overs: string } | null;
  totalDeliveriesCommitted: number;
}

const DEFAULT_MODEL = 'gemini-2.5-flash';
const TEMPLATE_MODEL = 'template-engine';
const ASK_CACHE_TTL_MS = 60_000;
const QUOTA_COOLDOWN_MS = 5 * 60_000;

type GenAiModule = typeof import('@google/genai', { with: { 'resolution-mode': 'import' } });

let cachedGenAi: InstanceType<GenAiModule['GoogleGenAI']> | null = null;
let cachedType: GenAiModule['Type'] | null = null;
let geminiCooldownUntilMs = 0;

const askResponseCache = new Map<string, { result: AskMatchResult; expiresAt: number }>();

async function getGenAiClient(): Promise<{
  ai: InstanceType<GenAiModule['GoogleGenAI']>;
  Type: GenAiModule['Type'];
} | null> {
  const apiKey = env.GEMINI_API_KEY.trim() || env.AI_API_KEY.trim();
  if (!apiKey) return null;
  if (!cachedGenAi || !cachedType) {
    const sdk = await import('@google/genai');
    cachedGenAi = new sdk.GoogleGenAI({ apiKey });
    cachedType = sdk.Type;
  }
  return { ai: cachedGenAi, Type: cachedType };
}

function getModelName(): string {
  return env.AI_MODERATION_MODEL.trim() || DEFAULT_MODEL;
}

export function isGeminiQuotaCoolingDown(): boolean {
  return Date.now() < geminiCooldownUntilMs;
}

export function markGeminiRateLimited(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  if (/\b429\b|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
    geminiCooldownUntilMs = Date.now() + QUOTA_COOLDOWN_MS;
    console.warn(`[gemini] Rate-limited (429); cooling down AI calls for ${QUOTA_COOLDOWN_MS / 1000}s.`);
    return true;
  }
  return false;
}

async function withTimeoutAndRetry<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  timeoutMs = 10_000,
  retries = 1,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (isGeminiQuotaCoolingDown()) {
      throw new Error('429 RESOURCE_EXHAUSTED (cooldown active)');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const result = await fn(controller.signal);
      clearTimeout(timer);
      return result;
    } catch (error) {
      clearTimeout(timer);
      lastError = error;
      if (markGeminiRateLimited(error)) {
        // Do not retry immediately on 429 quota exhaustion
        throw error;
      }
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

/**
 * Determines whether a delivery is a high-impact event (wicket or 50/100 milestone)
 * worthy of a Gemini AI commentary call. Ordinary balls use deterministic templates.
 */
export function isHighImpactDelivery(
  ball: PersistedBall,
  scoreboard: ComputedScoreboard,
): boolean {
  if (ball.is_wicket) return true;

  const totalDeliveryRuns = ball.runs_batter + ball.runs_extras;
  const prevTeamRuns = scoreboard.totalRuns - totalDeliveryRuns;
  if (
    totalDeliveryRuns > 0 &&
    Math.floor(scoreboard.totalRuns / 50) > Math.floor(Math.max(0, prevTeamRuns) / 50)
  ) {
    return true;
  }

  const batter = scoreboard.batters.find((b) => b.name === ball.batter_name);
  if (batter && ball.runs_batter > 0) {
    const prevBatterRuns = batter.runs - ball.runs_batter;
    if (
      Math.floor(batter.runs / 50) > Math.floor(Math.max(0, prevBatterRuns) / 50)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Deterministic, strictly factual template commentary for ordinary deliveries
 * (and fallback when Gemini is unavailable/rate-limited). Never claims to be Gemini.
 */
export function buildTemplateCommentary(params: {
  ball: PersistedBall;
  scoreboard: ComputedScoreboard;
}): string {
  const { ball, scoreboard } = params;
  const overBall = `${ball.over_number}.${ball.ball_number}`;
  const score = `${scoreboard.battingTeam} ${scoreboard.totalRuns}/${scoreboard.wickets} (${scoreboard.overs})`;

  if (ball.is_wicket) {
    const mode = ball.wicket_type ? ` (${ball.wicket_type})` : '';
    return `${overBall} WICKET! ${ball.batter_name} is out${mode} off ${ball.bowler_name}. ${score}.`;
  }
  if (ball.extra_type === 'wide') {
    return `${overBall} Wide called against ${ball.bowler_name}; ${ball.runs_extras} extra to ${scoreboard.battingTeam}. ${score}.`;
  }
  if (ball.extra_type === 'no_ball') {
    return `${overBall} No-ball from ${ball.bowler_name} to ${ball.batter_name}; ${ball.runs_batter + ball.runs_extras} run(s) added. ${score}.`;
  }
  if (ball.extra_type === 'bye') {
    return `${overBall} ${ball.runs_extras} bye(s) taken as ${ball.bowler_name} beats ${ball.batter_name}. ${score}.`;
  }
  if (ball.extra_type === 'leg_bye') {
    return `${overBall} ${ball.runs_extras} leg bye(s) off ${ball.batter_name}'s pads against ${ball.bowler_name}. ${score}.`;
  }
  if (ball.runs_batter === 6) {
    return `${overBall} SIX! ${ball.batter_name} dispatches ${ball.bowler_name} over the boundary. ${score}.`;
  }
  if (ball.runs_batter === 4) {
    return `${overBall} FOUR! ${ball.batter_name} finds the fence off ${ball.bowler_name}. ${score}.`;
  }
  if (ball.runs_batter === 0) {
    return `${overBall} Dot ball — ${ball.bowler_name} keeps ${ball.batter_name} quiet. ${score}.`;
  }
  return `${overBall} ${ball.batter_name} takes ${ball.runs_batter} run${ball.runs_batter > 1 ? 's' : ''} off ${ball.bowler_name}. ${score}.`;
}

/**
 * Generates commentary for every committed delivery:
 * - Ordinary balls: deterministic template commentary (zero Gemini API quota used).
 * - Wickets & milestones: uses Gemini when available, falling back cleanly to templates on 429/error.
 */
export async function generateBallCommentary(params: {
  ball: PersistedBall;
  match: PersistedMatch;
  scoreboard: ComputedScoreboard;
}): Promise<{ text: string; model: string }> {
  const { ball, match, scoreboard } = params;
  const fallbackText = buildTemplateCommentary({ ball, scoreboard });

  if (!isHighImpactDelivery(ball, scoreboard) || isGeminiQuotaCoolingDown()) {
    return { text: fallbackText, model: TEMPLATE_MODEL };
  }

  const client = await getGenAiClient();
  if (!client) {
    return { text: fallbackText, model: TEMPLATE_MODEL };
  }
  const { ai } = client;
  const model = getModelName();

  const factPayload = {
    match: `${match.team_home} vs ${match.team_away}`,
    innings: ball.innings,
    overBall: `${ball.over_number}.${ball.ball_number}`,
    batter: ball.batter_name,
    bowler: ball.bowler_name,
    runsBatter: ball.runs_batter,
    runsExtras: ball.runs_extras,
    extraType: ball.extra_type,
    isLegal: ball.is_legal,
    isWicket: ball.is_wicket,
    wicketType: ball.wicket_type,
    currentScore: `${scoreboard.battingTeam} ${scoreboard.totalRuns}/${scoreboard.wickets} (${scoreboard.overs} ov)`,
  };

  try {
    const text = await withTimeoutAndRetry(async () => {
      const response = await ai.models.generateContent({
        model,
        contents: `Write 1 short, crisp cricket broadcast commentary sentence (max 28 words) for this key moment:\n${JSON.stringify(factPayload)}`,
        config: {
          temperature: 0.3,
          thinkingConfig: { thinkingBudget: 0 },
          systemInstruction:
            'You are a live cricket commentator. Describe ONLY the exact delivery facts provided in JSON. Never invent runs, wickets, player names, or statistics not in the JSON.',
        },
      });
      return response.text?.trim() || '';
    }, 9_000, 1);

    if (!text) return { text: fallbackText, model: TEMPLATE_MODEL };
    return { text, model };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Gemini commentary error';
    console.warn(`[ai-commentary] Using template fallback for seq=${ball.sequence_number}: ${msg}`);
    return { text: fallbackText, model: TEMPLATE_MODEL };
  }
}

function checkUnanswerableFutureQuestion(question: string): string | null {
  const q = question.toLowerCase();
  if (
    /\b(final score|who will win|predict.*score|will .* win|score tomorrow|next match|future)\b/i.test(
      q,
    )
  ) {
    if (q.includes('final score')) {
      return 'I cannot predict the exact final score from the available match data.';
    }
    return 'I cannot answer this because the requested future or external information is not available in this match data.';
  }
  return null;
}

/**
 * Answers a user's question strictly grounded in the single match's PostgreSQL context,
 * with TTL caching per (matchId, question, lastSequence) and clean 429/unavailable handling.
 */
export async function answerMatchQuestion(
  question: string,
  context: GroundedMatchContext,
): Promise<AskMatchResult> {
  const model = getModelName();
  const baseStrip: Array<{ label: string; value: string }> = [
    {
      label: 'Score',
      value: `${context.scoreboard.totalRuns}/${context.scoreboard.wickets} (${context.scoreboard.overs})`,
    },
    { label: 'CRR', value: context.scoreboard.runRate.toFixed(2) },
    {
      label: 'Boundaries',
      value: `${context.boundaries.fours}×4 · ${context.boundaries.sixes}×6`,
    },
  ];

  const futureRefusal = checkUnanswerableFutureQuestion(question);
  if (futureRefusal) {
    return {
      answer: futureRefusal,
      refused: true,
      metricStrip: baseStrip,
      model,
    };
  }

  const cacheKey = `${context.matchId}:${context.scoreboard.lastSequence}:${question.trim().toLowerCase()}`;
  const cached = askResponseCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.result, cached: true };
  }

  const client = await getGenAiClient();
  if (!client) {
    throw new AppError(
      'Ask the Match AI is temporarily unavailable (AI key not configured on server).',
      503,
      'AI_UNAVAILABLE',
    );
  }
  const { ai, Type } = client;

  let response: string;
  try {
    response = await withTimeoutAndRetry(async () => {
      const res = await ai.models.generateContent({
        model,
        contents: `MATCH_CONTEXT_JSON:\n${JSON.stringify(context)}\n\nUSER_QUESTION:\n${question}`,
        config: {
          temperature: 0,
          thinkingConfig: { thinkingBudget: 0 },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              answer: { type: Type.STRING },
              refused: { type: Type.BOOLEAN },
            },
            required: ['answer', 'refused'],
          },
          systemInstruction: `You are "Ask the Match", a strictly grounded cricket match analyst for ${context.title} (${context.matchId}).
RULES:
1. Use ONLY numbers, names, and facts present in MATCH_CONTEXT_JSON.
2. NEVER invent player names, runs, wickets, predictions, or external cricket trivia.
3. If the question asks about anything not present in MATCH_CONTEXT_JSON (e.g., future outcomes, another match, a player not in batters/bowlers, or unrelated topics), set "refused": true and reply clearly: "I cannot answer this because the requested information is not available in this match data." (or politely state Ask the Match only covers the selected match).
4. Keep answers short, crisp, and cricket-focused (1-3 sentences).`,
        },
      });
      return res.text?.trim() || '';
    }, 10_000, 1);
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Gemini request failed';
    const safeMsg = rawMsg.replace(/key=[^&\s]+/gi, 'key=***');
    console.error(`[ai-ask] Gemini error (${model}): ${safeMsg}`);
    const status = /\b429\b|RESOURCE_EXHAUSTED|quota|cooldown/i.test(safeMsg) ? 429 : 503;
    throw new AppError(
      status === 429
        ? 'Ask the Match AI is temporarily rate-limited by Gemini quota. Please try again shortly.'
        : 'Ask the Match AI is temporarily unavailable.',
      status,
      status === 429 ? 'AI_RATE_LIMITED' : 'AI_UNAVAILABLE',
    );
  }

  const parsed = JSON.parse(response) as { answer?: string; refused?: boolean };
  const result: AskMatchResult = {
    answer:
      parsed.answer?.trim() ||
      'I cannot answer this because the requested information is not available in this match data.',
    refused: Boolean(parsed.refused),
    metricStrip: baseStrip,
    model,
  };

  askResponseCache.set(cacheKey, { result, expiresAt: Date.now() + ASK_CACHE_TTL_MS });
  if (askResponseCache.size > 200) {
    const now = Date.now();
    for (const [k, v] of askResponseCache) {
      if (v.expiresAt <= now) askResponseCache.delete(k);
    }
  }

  return result;
}

/**
 * Generates exactly 3 grounded highlights when an innings completes.
 */
export async function generateInningsHighlights(
  context: GroundedMatchContext,
): Promise<{ highlights: InningsHighlight[]; model: string } | null> {
  if (isGeminiQuotaCoolingDown()) return null;

  const client = await getGenAiClient();
  if (!client) return null;
  const { ai, Type } = client;

  const model = getModelName();
  const inningsPayload = {
    match: context.title,
    innings: context.scoreboard.innings,
    battingTeam: context.scoreboard.battingTeam,
    bowlingTeam: context.scoreboard.bowlingTeam,
    totalRuns: context.scoreboard.totalRuns,
    wickets: context.scoreboard.wickets,
    overs: context.scoreboard.overs,
    runRate: context.scoreboard.runRate,
    extras: context.scoreboard.extras,
    boundaries: context.boundaries,
    batters: context.scoreboard.batters,
    bowlers: context.scoreboard.bowlers,
    statusLine: context.scoreboard.statusLine,
  };

  try {
    const raw = await withTimeoutAndRetry(async () => {
      const res = await ai.models.generateContent({
        model,
        contents: `Generate exactly 3 innings highlights grounded strictly in this completed innings JSON:\n${JSON.stringify(inningsPayload)}`,
        config: {
          temperature: 0.2,
          thinkingConfig: { thinkingBudget: 0 },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              highlights: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    detail: { type: Type.STRING },
                  },
                  required: ['title', 'detail'],
                },
              },
            },
            required: ['highlights'],
          },
          systemInstruction:
            'You summarize completed cricket innings into EXACTLY 3 highlights. Every player name, run total, wicket count, and over figure MUST come strictly from the supplied JSON. Never invent events or statistics.',
        },
      });
      return res.text?.trim() || '';
    }, 10_000, 1);

    const parsed = JSON.parse(raw) as { highlights?: InningsHighlight[] };
    const list = Array.isArray(parsed.highlights) ? parsed.highlights.slice(0, 3) : [];
    if (list.length !== 3) return null;

    return { highlights: list, model };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Gemini summary error';
    console.warn(`[ai-summary] Failed to generate highlights: ${msg}`);
    return null;
  }
}
