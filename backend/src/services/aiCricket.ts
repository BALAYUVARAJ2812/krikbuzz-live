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
const DATABASE_ENGINE_MODEL = 'database-engine';
const ASK_CACHE_TTL_MS = 60_000;
const QUOTA_COOLDOWN_MS = 5 * 60_000;

type GenAiModule = typeof import('@google/genai', { with: { 'resolution-mode': 'import' } });

let cachedGenAi: InstanceType<GenAiModule['GoogleGenAI']> | null = null;
let cachedType: GenAiModule['Type'] | null = null;
let geminiCooldownUntilMs = 0;

const askResponseCache = new Map<string, { result: AskMatchResult; expiresAt: number }>();
const inFlightAskRequests = new Map<string, Promise<AskMatchResult>>();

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
  if (ball.runs_batter === 3) {
    return `${overBall} Three runs! ${ball.batter_name} pushes ${ball.bowler_name} into the deep and sprints back for three. ${score}.`;
  }
  if (ball.runs_batter === 2) {
    return `${overBall} Double taken — ${ball.batter_name} works ${ball.bowler_name} into the gap for 2. ${score}.`;
  }
  if (ball.runs_batter === 1) {
    return `${overBall} Single rotated — ${ball.batter_name} takes 1 off ${ball.bowler_name}. ${score}.`;
  }
  if (ball.runs_batter === 0) {
    return `${overBall} Dot ball — ${ball.bowler_name} keeps ${ball.batter_name} quiet. ${score}.`;
  }
  return `${overBall} ${ball.batter_name} takes ${ball.runs_batter} runs off ${ball.bowler_name}. ${score}.`;
}

/**
 * Generates commentary for every committed delivery using deterministic,
 * strictly factual templates (zero Gemini API quota consumed by the simulator).
 */
export async function generateBallCommentary(params: {
  ball: PersistedBall;
  match: PersistedMatch;
  scoreboard: ComputedScoreboard;
}): Promise<{ text: string; model: string }> {
  const { ball, scoreboard } = params;
  return {
    text: buildTemplateCommentary({ ball, scoreboard }),
    model: TEMPLATE_MODEL,
  };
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
 * Answers simple, factual match questions directly from the PostgreSQL-grounded context
 * without consuming Gemini API quota. Returns null for complex/open-ended questions.
 */
export function tryDeterministicMatchAnswer(
  question: string,
  context: GroundedMatchContext,
): Omit<AskMatchResult, 'metricStrip' | 'model'> | null {
  const q = question.trim().toLowerCase();
  const sb = context.scoreboard;

  // Skip deterministic shortcut if the question asks for analysis/why/comparison/strategy
  if (/\b(why|compare|should|strategy|analysis|analyse|analyze|turning point|momentum|likely to win|who is likely|opinion|explain)\b/i.test(q)) {
    return null;
  }

  // Runs needed to win / target
  if (/\b(runs?\s+(?:are\s+)?needed|need(?:ed)?\s+to\s+win|target|chase|chasing)\b/i.test(q)) {
    if (sb.target !== null && sb.runsNeeded !== null) {
      const rrr = sb.requiredRunRate !== null ? ` (required run rate ${sb.requiredRunRate.toFixed(2)})` : '';
      return {
        answer: `${sb.battingTeam} need ${sb.runsNeeded} more run${sb.runsNeeded === 1 ? '' : 's'} from ${sb.ballsRemaining} ball${sb.ballsRemaining === 1 ? '' : 's'} to reach the target of ${sb.target}${rrr}.`,
        refused: false,
      };
    }
    return {
      answer: `There is no target set yet because this is the first innings (${sb.battingTeam} ${sb.totalRuns}/${sb.wickets} in ${sb.overs} overs).`,
      refused: false,
    };
  }

  // Overs / balls remaining
  if (/\b((?:overs?|balls?)\s+(?:are\s+|is\s+)?(?:remaining|left)|how\s+many\s+(?:overs?|balls?)\s+(?:are\s+)?(?:remaining|left))\b/i.test(q)) {
    const wholeOvers = Math.floor(sb.ballsRemaining / 6);
    const remBalls = sb.ballsRemaining % 6;
    return {
      answer: `There are ${sb.ballsRemaining} legal ball${sb.ballsRemaining === 1 ? '' : 's'} (${wholeOvers}.${remBalls} overs) remaining in innings ${sb.innings}. Current progress is ${sb.overs} overs.`,
      refused: false,
    };
  }

  // Boundaries (4s and 6s)
  if (/\b(boundar(?:y|ies)|fours?|sixes|4s|6s)\b/i.test(q)) {
    return {
      answer: `${context.boundaries.totalBoundaries} boundaries have been scored so far in innings ${sb.innings}: ${context.boundaries.fours} fours and ${context.boundaries.sixes} sixes.`,
      refused: false,
    };
  }

  // Most wickets / top wicket taker
  if (/\b(most\s+wickets?|top\s+wicket|highest\s+wicket|leading\s+wicket|who\s+has\s+taken\s+the\s+most)\b/i.test(q)) {
    if (!context.topWicketTaker || context.topWicketTaker.wickets === 0) {
      return {
        answer: `No wickets have fallen yet in innings ${sb.innings} (${sb.battingTeam} ${sb.totalRuns}/${sb.wickets}).`,
        refused: false,
      };
    }
    const t = context.topWicketTaker;
    return {
      answer: `${t.name} leads the wicket-takers with ${t.wickets} wicket${t.wickets === 1 ? '' : 's'} for ${t.runsConceded} runs in ${t.overs} overs.`,
      refused: false,
    };
  }

  // Current run rate / required run rate
  if (/\b(run\s*rate|crr|rrr|scoring\s+rate)\b/i.test(q)) {
    const rrrPart =
      sb.requiredRunRate !== null ? ` Required run rate is ${sb.requiredRunRate.toFixed(2)}.` : '';
    return {
      answer: `The current run rate for ${sb.battingTeam} is ${sb.runRate.toFixed(2)} (${sb.totalRuns}/${sb.wickets} in ${sb.overs} overs).${rrrPart}`,
      refused: false,
    };
  }

  // Currently batting / batter performance
  if (/\b(who\s+is\s+(?:currently\s+)?batting|currently\s+batting|at\s+the\s+crease|current\s+batter|how\s+is\s+the\s+current\s+batter)\b/i.test(q)) {
    const notOut = sb.batters.filter((b) => !b.isOut);
    if (notOut.length === 0) {
      return {
        answer: `No active batters are recorded right now for innings ${sb.innings} (${sb.battingTeam} ${sb.totalRuns}/${sb.wickets}).`,
        refused: false,
      };
    }
    const summary = notOut
      .map((b) => `${b.name} (${b.runs}* off ${b.balls} balls, SR ${b.strikeRate.toFixed(1)}, ${b.fours}×4, ${b.sixes}×6)`)
      .join(' and ');
    return {
      answer: `Currently batting for ${sb.battingTeam}: ${summary}.`,
      refused: false,
    };
  }

  // Top run scorer
  if (/\b(top\s+(?:run\s+)?scorer|highest\s+scorer|most\s+runs|leading\s+scorer)\b/i.test(q)) {
    if (!context.topRunScorer) {
      return {
        answer: `No batting statistics are available yet for innings ${sb.innings}.`,
        refused: false,
      };
    }
    const top = context.topRunScorer;
    return {
      answer: `${top.name} is the top run-scorer with ${top.runs} runs off ${top.balls} balls.`,
      refused: false,
    };
  }

  // Previous over summary
  if (/\b(previous\s+over|last\s+over)\b/i.test(q)) {
    if (context.previousOverBalls.length === 0) {
      return {
        answer: 'No completed previous over is available yet in the database.',
        refused: false,
      };
    }
    const desc = context.previousOverBalls
      .map((b) => {
        if (b.isWicket) return `${b.overBall} W (${b.batter})`;
        if (b.extraType) return `${b.overBall} ${b.runsExtras}${b.extraType[0].toUpperCase()}`;
        return `${b.overBall} ${b.runsBatter}`;
      })
      .join(', ');
    return {
      answer: `Previous over deliveries: ${desc}.`,
      refused: false,
    };
  }

  // Extras
  if (/\b(extras?|wides?|no[-\s]?balls?|byes?|leg[-\s]?byes?)\b/i.test(q)) {
    const e = sb.extras;
    return {
      answer: `Extras total ${e.total}: ${e.wides} wides, ${e.noBalls} no-balls, ${e.byes} byes, and ${e.legByes} leg-byes.`,
      refused: false,
    };
  }

  // Current score / wickets fallen
  if (/\b(current\s+score|what(?:'s|\s+is)\s+the\s+score|score\s+right\s+now|how\s+many\s+wickets\s+(?:have\s+)?fallen|total\s+runs)\b/i.test(q)) {
    return {
      answer: `${sb.battingTeam} are currently ${sb.totalRuns}/${sb.wickets} after ${sb.overs} overs (run rate ${sb.runRate.toFixed(2)}).`,
      refused: false,
    };
  }

  return null;
}

/**
 * Answers a user's question strictly grounded in the single match's PostgreSQL context:
 * - Refuses future/external questions immediately without calling Gemini.
 * - Answers simple factual questions directly from PostgreSQL (zero Gemini quota used).
 * - Deduplicates concurrent identical requests & caches Gemini answers per (matchId, lastSequence, question).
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
      model: DATABASE_ENGINE_MODEL,
    };
  }

  const deterministic = tryDeterministicMatchAnswer(question, context);
  if (deterministic) {
    return {
      ...deterministic,
      metricStrip: baseStrip,
      model: DATABASE_ENGINE_MODEL,
    };
  }

  const cacheKey = `${context.matchId}:${context.scoreboard.lastSequence}:${question.trim().toLowerCase()}`;
  const cached = askResponseCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.result, cached: true };
  }

  const inFlight = inFlightAskRequests.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const requestPromise = (async (): Promise<AskMatchResult> => {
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
      if (/\b429\b|RESOURCE_EXHAUSTED|quota|cooldown/i.test(safeMsg)) {
        throw new AppError(
          'Ask the Match AI is temporarily rate-limited by Gemini quota. You can still ask factual questions like current score, run rate, wickets, boundaries, or overs remaining.',
          429,
          'AI_RATE_LIMITED',
        );
      }
      if (/API_KEY_INVALID|invalid.*api.*key|\b401\b|\b403\b/i.test(safeMsg)) {
        throw new AppError(
          'Ask the Match AI is temporarily unavailable due to an invalid AI service configuration.',
          503,
          'AI_UNAVAILABLE',
        );
      }
      if (/abort|timeout/i.test(safeMsg)) {
        throw new AppError(
          'Ask the Match AI timed out. Please try again in a moment.',
          504,
          'AI_TIMEOUT',
        );
      }
      throw new AppError(
        'Ask the Match AI is temporarily unavailable. Please try again shortly.',
        503,
        'AI_UNAVAILABLE',
      );
    }

    if (!response) {
      throw new AppError(
        'Ask the Match AI returned an empty response. Please try again.',
        503,
        'AI_EMPTY_RESPONSE',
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
  })();

  inFlightAskRequests.set(cacheKey, requestPromise);
  try {
    return await requestPromise;
  } finally {
    inFlightAskRequests.delete(cacheKey);
  }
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
