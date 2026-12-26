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

type GenAiModule = typeof import('@google/genai', { with: { 'resolution-mode': 'import' } });

let cachedGenAi: InstanceType<GenAiModule['GoogleGenAI']> | null = null;
let cachedType: GenAiModule['Type'] | null = null;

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

async function withTimeoutAndRetry<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  timeoutMs = 10_000,
  retries = 1,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const result = await fn(controller.signal);
      clearTimeout(timer);
      return result;
    } catch (error) {
      clearTimeout(timer);
      lastError = error;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }
  }
  throw lastError;
}

/**
 * Generates short, grounded ball-by-ball commentary using ONLY actual delivery & scoreboard data.
 * Never throws or blocks live match broadcasting if Gemini is unavailable.
 */
export async function generateBallCommentary(params: {
  ball: PersistedBall;
  match: PersistedMatch;
  scoreboard: ComputedScoreboard;
}): Promise<{ text: string; model: string } | null> {
  const client = await getGenAiClient();
  if (!client) return null;
  const { ai } = client;

  const model = getModelName();
  const { ball, match, scoreboard } = params;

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
        contents: `Write 1 short, crisp cricket broadcast commentary sentence (max 28 words) for this exact delivery:\n${JSON.stringify(factPayload)}`,
        config: {
          temperature: 0.3,
          thinkingConfig: { thinkingBudget: 0 },
          systemInstruction:
            'You are a live cricket commentator. Describe ONLY the exact delivery facts provided in JSON. Never invent runs, wickets, player names, shot types not implied by runs, or statistics not in the JSON.',
        },
      });
      return response.text?.trim() || '';
    }, 9_000, 1);

    if (!text) return null;
    return { text, model };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Gemini commentary error';
    console.warn(`[ai-commentary] Non-blocking fallback for seq=${ball.sequence_number}: ${msg}`);
    return null;
  }
}

/**
 * Deterministic pre-check for unanswerable future predictions so we never hallucinate.
 */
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
 * Answers a user's question strictly grounded in the single match's PostgreSQL context.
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
    // Strip any potential key query params before logging/returning
    const safeMsg = rawMsg.replace(/key=[^&\s]+/gi, 'key=***');
    console.error(`[ai-ask] Gemini error (${model}): ${safeMsg}`);
    throw new AppError(`AI service unavailable (${safeMsg})`, 503, 'AI_UNAVAILABLE');
  }

  const parsed = JSON.parse(response) as { answer?: string; refused?: boolean };
  return {
    answer:
      parsed.answer?.trim() ||
      'I cannot answer this because the requested information is not available in this match data.',
    refused: Boolean(parsed.refused),
    metricStrip: baseStrip,
    model,
  };
}

/**
 * Generates exactly 3 grounded highlights when an innings completes.
 */
export async function generateInningsHighlights(
  context: GroundedMatchContext,
): Promise<{ highlights: InningsHighlight[]; model: string } | null> {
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
