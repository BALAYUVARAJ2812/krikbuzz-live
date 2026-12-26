import { AppError } from '../middleware/errorHandler';
import {
  computeInningsScoreboard,
  isLegalDelivery,
  type ComputedScoreboard,
  type DeliveryRecord,
  type ExtraType,
} from '../services/cricketScoring';
import {
  computeActualOverResult,
  scoreOverPrediction,
  type ActualOverResult,
} from '../services/predictionScoring';
import type { GroundedMatchContext, InningsHighlight } from '../services/aiCricket';
import { getDatabasePool, isDatabaseConfigured } from './pool';

export interface PersistedMatch {
  id: string;
  slug: string;
  title: string;
  format: 'T20' | 'ODI' | 'TEST';
  team_home: string;
  team_away: string;
  venue: string | null;
  status: 'scheduled' | 'live' | 'innings_break' | 'completed';
  is_demo: boolean;
  last_sequence: number;
  state_json: ComputedScoreboard;
  started_at: string | null;
  updated_at: string;
}

export interface PersistedBall {
  id: string;
  match_id: string;
  sequence_number: number;
  innings: number;
  over_number: number;
  ball_number: number;
  batter_name: string;
  bowler_name: string;
  runs_batter: number;
  runs_extras: number;
  extra_type: ExtraType;
  is_legal: boolean;
  is_wicket: boolean;
  wicket_type: string | null;
  commentary: string | null;
  created_at: string;
}

export interface PersistedChatMessage {
  id: string;
  match_id: string;
  user_id: string | null;
  display_name: string;
  username?: string;
  body: string;
  moderation_status?: 'approved' | 'blocked';
  created_at: string;
}

export interface PersistedPrediction {
  id: string;
  match_id: string;
  user_id: string;
  prompt_key: string;
  choice: string;
  innings: number;
  over_number: number | null;
  predicted_runs: number | null;
  predicted_wicket: boolean;
  actual_runs: number | null;
  actual_wickets: number | null;
  status: 'pending' | 'locked' | 'scored';
  is_correct: boolean | null;
  outcome: 'pending' | 'won' | 'lost' | 'void';
  points_awarded: number;
  locked_at: string | null;
  scored_at: string | null;
  created_at: string;
}

export interface LockedOverEvent {
  innings: number;
  overNumber: number;
  lockedCount: number;
}

export interface ScoredOverEvent {
  innings: number;
  overNumber: number;
  actual: ActualOverResult;
  scoredCount: number;
  winnersCount: number;
}

export interface LeaderboardRow {
  rank: number;
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  points: number;
  total_predictions: number;
  total_settled: number;
  total_won: number;
  accuracy_pct: number;
}

export const INITIAL_DEMO_SCOREBOARD: ComputedScoreboard = computeInningsScoreboard({
  deliveries: [],
  innings: 1,
  battingTeam: 'IND',
  bowlingTeam: 'AUS',
  maxBalls: 120,
  target: null,
});

function requirePool() {
  if (!isDatabaseConfigured()) {
    throw new AppError(
      'PostgreSQL database is not configured. Set DATABASE_URL in backend/.env.',
      503,
      'DATABASE_NOT_CONFIGURED',
    );
  }
  return getDatabasePool();
}

export function toDeliveryRecord(row: PersistedBall): DeliveryRecord {
  return {
    sequenceNumber: Number(row.sequence_number),
    innings: Number(row.innings),
    overNumber: Number(row.over_number),
    ballNumber: Number(row.ball_number),
    batterName: row.batter_name,
    bowlerName: row.bowler_name,
    runsBatter: Number(row.runs_batter),
    runsExtras: Number(row.runs_extras),
    extraType: row.extra_type,
    isLegal: Boolean(row.is_legal),
    isWicket: Boolean(row.is_wicket),
    wicketType: row.wicket_type,
    commentary: row.commentary,
  };
}

function normalizeMatchRow(row: PersistedMatch): PersistedMatch {
  return {
    ...row,
    last_sequence: Number(row.last_sequence ?? 0),
  };
}

function normalizeBallRow(row: PersistedBall): PersistedBall {
  return {
    ...row,
    sequence_number: Number(row.sequence_number),
    innings: Number(row.innings),
    over_number: Number(row.over_number),
    ball_number: Number(row.ball_number),
    runs_batter: Number(row.runs_batter),
    runs_extras: Number(row.runs_extras),
  };
}

export async function ensureDemoMatch(): Promise<PersistedMatch> {
  const pool = requirePool();

  await pool.query(
    `INSERT INTO public.matches (slug, title, format, team_home, team_away, venue, status, is_demo, last_sequence, state_json, started_at)
     VALUES ($1, $2, 'T20', 'India', 'Australia', 'M. Chinnaswamy Stadium, Bengaluru', 'live', TRUE, 0, $3::jsonb, NOW())
     ON CONFLICT (slug) DO NOTHING`,
    ['demo', 'India vs Australia — Always-Live Demo T20', JSON.stringify(INITIAL_DEMO_SCOREBOARD)],
  );

  const { rows } = await pool.query<PersistedMatch>(
    `SELECT id, slug, title, format, team_home, team_away, venue, status, is_demo, last_sequence, state_json, started_at, updated_at
     FROM public.matches
     WHERE slug = $1
     LIMIT 1`,
    ['demo'],
  );

  if (!rows[0]) {
    throw new AppError('Failed to initialize demo match record.', 500, 'DEMO_MATCH_ERROR');
  }

  return normalizeMatchRow(rows[0]);
}

export async function listMatches(): Promise<PersistedMatch[]> {
  const pool = requirePool();
  const { rows } = await pool.query<PersistedMatch>(
    `SELECT id, slug, title, format, team_home, team_away, venue, status, is_demo, last_sequence, state_json, started_at, updated_at
     FROM public.matches
     ORDER BY is_demo DESC, created_at DESC`,
  );
  return rows.map(normalizeMatchRow);
}

export async function getMatchBySlug(slug: string): Promise<PersistedMatch | null> {
  const pool = requirePool();
  const { rows } = await pool.query<PersistedMatch>(
    `SELECT id, slug, title, format, team_home, team_away, venue, status, is_demo, last_sequence, state_json, started_at, updated_at
     FROM public.matches
     WHERE slug = $1
     LIMIT 1`,
    [slug],
  );
  return rows[0] ? normalizeMatchRow(rows[0]) : null;
}

export async function updateMatchMetadata(
  slug: string,
  updates: Partial<Pick<PersistedMatch, 'status' | 'venue' | 'title'>>,
): Promise<PersistedMatch | null> {
  const pool = requirePool();
  const { rows } = await pool.query<PersistedMatch>(
    `UPDATE public.matches
     SET status = COALESCE($2, status),
         venue = COALESCE($3, venue),
         title = COALESCE($4, title),
         updated_at = NOW()
     WHERE slug = $1
     RETURNING id, slug, title, format, team_home, team_away, venue, status, is_demo, last_sequence, state_json, started_at, updated_at`,
    [slug, updates.status ?? null, updates.venue ?? null, updates.title ?? null],
  );
  return rows[0] ? normalizeMatchRow(rows[0]) : null;
}

export async function listBallsForMatch(matchId: string, limit = 300): Promise<PersistedBall[]> {
  const pool = requirePool();
  const { rows } = await pool.query<PersistedBall>(
    `SELECT id, match_id, sequence_number, innings, over_number, ball_number, batter_name, bowler_name,
            runs_batter, runs_extras, extra_type, is_legal, is_wicket, wicket_type, commentary, created_at
     FROM public.balls
     WHERE match_id = $1
     ORDER BY sequence_number ASC
     LIMIT $2`,
    [matchId, Math.min(500, Math.max(1, limit))],
  );
  return rows.map(normalizeBallRow);
}

/**
 * Fetches all committed deliveries strictly after `afterSequence` in ascending sequence order.
 * Powers deterministic reconnection and missed-ball replay.
 */
export async function listBallsAfterSequence(
  matchId: string,
  afterSequence: number,
  limit = 200,
): Promise<PersistedBall[]> {
  const pool = requirePool();
  const safeAfter = Math.max(0, Math.floor(afterSequence));
  const { rows } = await pool.query<PersistedBall>(
    `SELECT id, match_id, sequence_number, innings, over_number, ball_number, batter_name, bowler_name,
            runs_batter, runs_extras, extra_type, is_legal, is_wicket, wicket_type, commentary, created_at
     FROM public.balls
     WHERE match_id = $1 AND sequence_number > $2
     ORDER BY sequence_number ASC
     LIMIT $3`,
    [matchId, safeAfter, Math.min(500, Math.max(1, limit))],
  );
  return rows.map(normalizeBallRow);
}

export interface CommitDeliveryInput {
  innings: number;
  overNumber: number;
  ballNumber: number;
  batterName: string;
  bowlerName: string;
  runsBatter: number;
  runsExtras: number;
  extraType: ExtraType;
  isWicket: boolean;
  wicketType: string | null;
  commentary: string;
  battingTeam: string;
  bowlingTeam: string;
  target: number | null;
  maxBalls?: number;
}

/**
 * Concurrency-safe atomic commit:
 * 1. Locks the match row (`FOR UPDATE`) so concurrent writers strictly serialize sequence assignment.
 * 2. Assigns `sequence_number = last_sequence + 1` (never duplicate, never gap on rollback).
 * 3. Inserts the delivery row with `is_legal` derived from `cricketScoring`.
 * 4. Recomputes the authoritative scoreboard via `computeInningsScoreboard` (single source of truth).
 * 5. Updates `matches.last_sequence`, `state_json`, and `status` in the same transaction.
 */
export async function commitDeliveryTransaction(
  matchId: string,
  input: CommitDeliveryInput,
): Promise<{
  ball: PersistedBall;
  match: PersistedMatch;
  scoreboard: ComputedScoreboard;
  lockedOver: LockedOverEvent | null;
  scoredOver: ScoredOverEvent | null;
}> {
  const pool = requirePool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const lockRes = await client.query<{ last_sequence: string }>(
      `SELECT last_sequence FROM public.matches WHERE id = $1 FOR UPDATE`,
      [matchId],
    );
    if (!lockRes.rows[0]) {
      throw new AppError('Match not found.', 404, 'MATCH_NOT_FOUND');
    }

    const maxBallRes = await client.query<{ max_seq: string }>(
      `SELECT COALESCE(MAX(sequence_number), 0) AS max_seq
       FROM public.balls
       WHERE match_id = $1`,
      [matchId],
    );

    const nextSeq =
      Math.max(
        Number(lockRes.rows[0].last_sequence),
        Number(maxBallRes.rows[0]?.max_seq ?? 0),
      ) + 1;
    const isLegal = isLegalDelivery(input.extraType);

    const ballInsert = await client.query<PersistedBall>(
      `INSERT INTO public.balls (
         match_id, sequence_number, innings, over_number, ball_number, batter_name, bowler_name,
         runs_batter, runs_extras, extra_type, is_legal, is_wicket, wicket_type, commentary
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING id, match_id, sequence_number, innings, over_number, ball_number, batter_name, bowler_name,
                 runs_batter, runs_extras, extra_type, is_legal, is_wicket, wicket_type, commentary, created_at`,
      [
        matchId,
        nextSeq,
        input.innings,
        input.overNumber,
        input.ballNumber,
        input.batterName,
        input.bowlerName,
        input.runsBatter,
        input.runsExtras,
        input.extraType,
        isLegal,
        input.isWicket,
        input.wicketType,
        input.commentary,
      ],
    );

    const committedBall = normalizeBallRow(ballInsert.rows[0]!);

    const inningsRows = await client.query<PersistedBall>(
      `SELECT id, match_id, sequence_number, innings, over_number, ball_number, batter_name, bowler_name,
              runs_batter, runs_extras, extra_type, is_legal, is_wicket, wicket_type, commentary, created_at
       FROM public.balls
       WHERE match_id = $1 AND innings = $2
       ORDER BY sequence_number ASC`,
      [matchId, input.innings],
    );

    const deliveryRecords = inningsRows.rows.map(normalizeBallRow).map(toDeliveryRecord);

    const scoreboard = computeInningsScoreboard({
      deliveries: deliveryRecords,
      innings: input.innings,
      battingTeam: input.battingTeam,
      bowlingTeam: input.bowlingTeam,
      maxBalls: input.maxBalls ?? 120,
      target: input.target,
    });

    // Automatic over-start locking: triggered on the first legal delivery of an over.
    let lockedOver: LockedOverEvent | null = null;
    if (isLegal && input.ballNumber === 1) {
      const lockPredRes = await client.query(
        `UPDATE public.predictions
         SET status = 'locked',
             locked_at = COALESCE(locked_at, NOW())
         WHERE match_id = $1 AND innings = $2 AND over_number = $3 AND status = 'pending'`,
        [matchId, input.innings, input.overNumber],
      );
      lockedOver = {
        innings: input.innings,
        overNumber: input.overNumber,
        lockedCount: lockPredRes.rowCount ?? 0,
      };
    }

    // Automatic over-complete scoring (or innings completion) — strictly guarded by scored_at IS NULL.
    let scoredOver: ScoredOverEvent | null = null;
    const actualOver = computeActualOverResult(deliveryRecords, input.innings, input.overNumber);
    const inningsEnded = scoreboard.status === 'innings_break' || scoreboard.status === 'completed';

    if (actualOver.isComplete || inningsEnded) {
      const pendingRows = await client.query<{
        id: string;
        user_id: string;
        predicted_runs: number;
        predicted_wicket: boolean;
      }>(
        `SELECT id, user_id, predicted_runs, predicted_wicket
         FROM public.predictions
         WHERE match_id = $1
           AND innings = $2
           AND over_number = $3
           AND status IN ('pending', 'locked')
           AND scored_at IS NULL
         FOR UPDATE`,
        [matchId, input.innings, input.overNumber],
      );

      let winnersCount = 0;
      for (const pred of pendingRows.rows) {
        const result = scoreOverPrediction(
          {
            predictedRuns: Number(pred.predicted_runs ?? 0),
            predictedWicket: Boolean(pred.predicted_wicket),
          },
          actualOver,
        );

        await client.query(
          `UPDATE public.predictions
           SET actual_runs = $2,
               actual_wickets = $3,
               points_awarded = $4,
               is_correct = $5,
               outcome = $6,
               status = 'scored',
               locked_at = COALESCE(locked_at, NOW()),
               scored_at = NOW()
           WHERE id = $1 AND scored_at IS NULL`,
          [
            pred.id,
            actualOver.actualRuns,
            actualOver.actualWickets,
            result.pointsAwarded,
            result.isCorrect,
            result.outcome,
          ],
        );

        if (result.pointsAwarded > 0) {
          await client.query(
            `UPDATE public.profiles
             SET points = points + $1,
                 updated_at = NOW()
             WHERE id = $2`,
            [result.pointsAwarded, pred.user_id],
          );
        }

        if (result.isCorrect) winnersCount += 1;
      }

      if (pendingRows.rows.length > 0) {
        scoredOver = {
          innings: input.innings,
          overNumber: input.overNumber,
          actual: actualOver,
          scoredCount: pendingRows.rows.length,
          winnersCount,
        };
      }
    }

    const matchUpdate = await client.query<PersistedMatch>(
      `UPDATE public.matches
       SET last_sequence = $2,
           state_json = $3::jsonb,
           status = $4,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, slug, title, format, team_home, team_away, venue, status, is_demo, last_sequence, state_json, started_at, updated_at`,
      [matchId, nextSeq, JSON.stringify(scoreboard), scoreboard.status],
    );

    await client.query('COMMIT');

    return {
      ball: committedBall,
      match: normalizeMatchRow(matchUpdate.rows[0]!),
      scoreboard,
      lockedOver,
      scoredOver,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function resetDemoMatch(matchId: string): Promise<PersistedMatch> {
  const pool = requirePool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM public.balls WHERE match_id = $1', [matchId]);
    const { rows } = await client.query<PersistedMatch>(
      `UPDATE public.matches
       SET last_sequence = 0,
           state_json = $2::jsonb,
           status = 'live',
           started_at = NOW(),
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, slug, title, format, team_home, team_away, venue, status, is_demo, last_sequence, state_json, started_at, updated_at`,
      [matchId, JSON.stringify(INITIAL_DEMO_SCOREBOARD)],
    );
    await client.query('COMMIT');
    return normalizeMatchRow(rows[0]!);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function createPrediction(params: {
  matchId: string;
  userId: string;
  promptKey: string;
  choice: string;
}): Promise<PersistedPrediction> {
  const pool = requirePool();
  const { rows } = await pool.query<PersistedPrediction>(
    `INSERT INTO public.predictions (match_id, user_id, prompt_key, choice, outcome, points_awarded)
     VALUES ($1, $2, $3, $4, 'pending', 0)
     ON CONFLICT (match_id, user_id, prompt_key)
     DO UPDATE SET choice = EXCLUDED.choice
       WHERE public.predictions.outcome = 'pending'
     RETURNING id, match_id, user_id, prompt_key, choice, outcome, points_awarded, created_at`,
    [params.matchId, params.userId, params.promptKey, params.choice],
  );

  if (!rows[0]) {
    throw new AppError(
      'This prediction is already settled and cannot be modified.',
      409,
      'PREDICTION_LOCKED',
    );
  }

  return rows[0];
}

export async function submitOverPrediction(params: {
  matchId: string;
  userId: string;
  innings: number;
  overNumber: number;
  predictedRuns: number;
  predictedWicket: boolean;
}): Promise<PersistedPrediction> {
  const pool = requirePool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Lock the match row so simultaneous prediction submission and over-start serialize safely.
    const matchRes = await client.query<{ status: string; state_json: ComputedScoreboard }>(
      `SELECT status, state_json FROM public.matches WHERE id = $1 FOR UPDATE`,
      [params.matchId],
    );
    const matchRow = matchRes.rows[0];
    if (!matchRow) {
      throw new AppError('Match not found.', 404, 'MATCH_NOT_FOUND');
    }
    if (matchRow.status === 'completed') {
      throw new AppError('Match is already completed; predictions are closed.', 409, 'MATCH_COMPLETED');
    }

    const currentInnings = Number(matchRow.state_json?.innings ?? 1);
    if (params.innings < currentInnings) {
      throw new AppError(
        `Innings ${params.innings} has already concluded; predictions are locked.`,
        409,
        'OVER_LOCKED',
      );
    }

    // Backend source-of-truth lock: check if ANY legal delivery of this over has been committed.
    const startedRes = await client.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM public.balls
         WHERE match_id = $1 AND innings = $2 AND over_number = $3 AND is_legal = TRUE
       ) AS exists`,
      [params.matchId, params.innings, params.overNumber],
    );
    if (startedRes.rows[0]?.exists) {
      throw new AppError(
        `Over ${params.overNumber + 1} (Innings ${params.innings}) has already started and is locked.`,
        409,
        'OVER_LOCKED',
      );
    }

    const promptKey = `over_${params.innings}_${params.overNumber}`;
    const choice = `${params.predictedRuns} runs${params.predictedWicket ? ' + W' : ''}`;

    const inserted = await client.query<PersistedPrediction>(
      `INSERT INTO public.predictions (
         match_id, user_id, prompt_key, choice,
         innings, over_number, predicted_runs, predicted_wicket,
         status, outcome, points_awarded
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending', 'pending', 0)
       RETURNING id, match_id, user_id, prompt_key, choice,
                 innings, over_number, predicted_runs, predicted_wicket,
                 actual_runs, actual_wickets, status, is_correct, outcome,
                 points_awarded, locked_at, scored_at, created_at`,
      [
        params.matchId,
        params.userId,
        promptKey,
        choice,
        params.innings,
        params.overNumber,
        params.predictedRuns,
        params.predictedWicket,
      ],
    );

    await client.query('COMMIT');
    return inserted.rows[0]!;
  } catch (error) {
    await client.query('ROLLBACK');
    const pgCode = (error as { code?: string })?.code;
    if (pgCode === '23505') {
      throw new AppError(
        `You already submitted a prediction for Over ${params.overNumber + 1} (Innings ${params.innings}).`,
        409,
        'DUPLICATE_PREDICTION',
      );
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function getOverPredictionState(matchId: string, userId?: string) {
  const pool = requirePool();
  const matchRes = await pool.query<{ status: string; state_json: ComputedScoreboard }>(
    `SELECT status, state_json FROM public.matches WHERE id = $1 LIMIT 1`,
    [matchId],
  );
  const matchRow = matchRes.rows[0];
  if (!matchRow) {
    throw new AppError('Match not found.', 404, 'MATCH_NOT_FOUND');
  }

  const currentInnings = Number(matchRow.state_json?.innings ?? 1);
  const legalBalls = Number(matchRow.state_json?.legalBalls ?? 0);
  const currentOverIndex = Math.floor(legalBalls / 6);
  const currentBallInOver = legalBalls % 6;

  // Next open over is the current over ONLY if no legal delivery has been bowled in it yet.
  const nextOpenOver = currentBallInOver === 0 ? currentOverIndex : currentOverIndex + 1;

  const startedOversRes = await pool.query<{ innings: number; over_number: number }>(
    `SELECT DISTINCT innings, over_number
     FROM public.balls
     WHERE match_id = $1 AND is_legal = TRUE
     ORDER BY innings ASC, over_number ASC`,
    [matchId],
  );

  const userPredictions = userId ? await listUserPredictions(matchId, userId) : [];

  return {
    matchStatus: matchRow.status,
    currentInnings,
    currentOverIndex,
    nextOpenOver: Math.min(19, nextOpenOver),
    lockedOvers: startedOversRes.rows.map((r) => ({
      innings: Number(r.innings),
      overNumber: Number(r.over_number),
    })),
    predictions: userPredictions,
  };
}

export async function listUserPredictions(
  matchId: string,
  userId: string,
): Promise<PersistedPrediction[]> {
  const pool = requirePool();
  const { rows } = await pool.query<PersistedPrediction>(
    `SELECT id, match_id, user_id, prompt_key, choice,
            innings, over_number, predicted_runs, predicted_wicket,
            actual_runs, actual_wickets, status, is_correct, outcome,
            points_awarded, locked_at, scored_at, created_at
     FROM public.predictions
     WHERE match_id = $1 AND user_id = $2
     ORDER BY innings DESC, over_number DESC NULLS LAST, created_at DESC`,
    [matchId, userId],
  );
  return rows;
}

export interface PersistedBallCommentary {
  id: string;
  match_id: string;
  ball_id: string;
  sequence_number: number;
  commentary_text: string;
  model_name: string;
  created_at: string;
}

export interface PersistedInningsSummary {
  id: string;
  match_id: string;
  innings: number;
  highlights: InningsHighlight[];
  model_name: string;
  created_at: string;
}

export async function saveBallCommentary(params: {
  matchId: string;
  ballId: string;
  sequenceNumber: number;
  commentaryText: string;
  modelName: string;
}): Promise<PersistedBallCommentary | null> {
  const pool = requirePool();
  const { rows } = await pool.query<PersistedBallCommentary>(
    `INSERT INTO public.ball_commentary (match_id, ball_id, sequence_number, commentary_text, model_name)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (ball_id) DO NOTHING
     RETURNING id, match_id, ball_id, sequence_number, commentary_text, model_name, created_at`,
    [
      params.matchId,
      params.ballId,
      params.sequenceNumber,
      params.commentaryText,
      params.modelName,
    ],
  );
  if (!rows[0]) return null;
  return { ...rows[0], sequence_number: Number(rows[0].sequence_number) };
}

export async function listBallCommentary(matchId: string, limit = 60) {
  const pool = requirePool();
  const { rows } = await pool.query(
    `SELECT
       bc.id,
       bc.match_id,
       bc.ball_id,
       bc.sequence_number,
       bc.commentary_text,
       bc.model_name,
       bc.created_at,
       b.innings,
       b.over_number,
       b.ball_number,
       b.batter_name,
       b.bowler_name,
       b.runs_batter,
       b.runs_extras,
       b.extra_type,
       b.is_legal,
       b.is_wicket,
       b.wicket_type
     FROM public.ball_commentary bc
     JOIN public.balls b ON b.id = bc.ball_id
     WHERE bc.match_id = $1
     ORDER BY bc.sequence_number DESC
     LIMIT $2`,
    [matchId, Math.min(200, Math.max(1, limit))],
  );
  return rows.map((r) => ({ ...r, sequence_number: Number(r.sequence_number) }));
}

export async function getInningsSummary(
  matchId: string,
  innings: number,
): Promise<PersistedInningsSummary | null> {
  const pool = requirePool();
  const { rows } = await pool.query<PersistedInningsSummary>(
    `SELECT id, match_id, innings, highlights, model_name, created_at
     FROM public.innings_summaries
     WHERE match_id = $1 AND innings = $2
     LIMIT 1`,
    [matchId, innings],
  );
  return rows[0] ?? null;
}

export async function saveInningsSummary(params: {
  matchId: string;
  innings: number;
  highlights: InningsHighlight[];
  modelName: string;
}): Promise<PersistedInningsSummary | null> {
  const pool = requirePool();
  const { rows } = await pool.query<PersistedInningsSummary>(
    `INSERT INTO public.innings_summaries (match_id, innings, highlights, model_name)
     VALUES ($1, $2, $3::jsonb, $4)
     ON CONFLICT (match_id, innings) DO NOTHING
     RETURNING id, match_id, innings, highlights, model_name, created_at`,
    [params.matchId, params.innings, JSON.stringify(params.highlights), params.modelName],
  );
  return rows[0] ?? null;
}

export async function saveMatchQaHistory(params: {
  matchId: string;
  userId?: string | null;
  question: string;
  answer: string;
  refused: boolean;
}): Promise<void> {
  const pool = requirePool();
  await pool.query(
    `INSERT INTO public.match_qa_history (match_id, user_id, question, answer, refused)
     VALUES ($1, $2, $3, $4, $5)`,
    [params.matchId, params.userId ?? null, params.question, params.answer, params.refused],
  );
}

/**
 * Parameterized, single-match grounded context builder for Ask the Match & Innings Summaries.
 * Strictly isolated to `matchSlug` — never mixes data across matches.
 */
export async function getGroundedMatchContext(
  matchSlug: string,
  inningsOverride?: number,
): Promise<{ match: PersistedMatch; context: GroundedMatchContext }> {
  const match =
    matchSlug === 'demo' ? await ensureDemoMatch() : await getMatchBySlug(matchSlug);
  if (!match) {
    throw new AppError(`Match not found: ${matchSlug}`, 404, 'MATCH_NOT_FOUND');
  }

  const allBalls = await listBallsForMatch(match.id, 500);
  const targetInnings = inningsOverride ?? Number(match.state_json?.innings ?? 1);
  const inningsBalls = allBalls.filter((b) => b.innings === targetInnings);

  const battingTeam =
    inningsOverride === 2
      ? match.state_json?.bowlingTeam || 'AUS'
      : match.state_json?.battingTeam || 'IND';
  const bowlingTeam =
    inningsOverride === 2
      ? match.state_json?.battingTeam || 'IND'
      : match.state_json?.bowlingTeam || 'AUS';

  const scoreboard = computeInningsScoreboard({
    deliveries: inningsBalls.map(toDeliveryRecord),
    innings: targetInnings,
    battingTeam,
    bowlingTeam,
    target: targetInnings === 2 ? match.state_json?.target ?? null : null,
  });

  const currentOverIndex = Math.floor(scoreboard.legalBalls / 6);
  const prevOverIndex = Math.max(0, currentOverIndex - 1);
  const previousOverBalls = inningsBalls
    .filter((b) => b.over_number === prevOverIndex)
    .map((b) => ({
      overBall: `${b.over_number}.${b.ball_number}`,
      batter: b.batter_name,
      bowler: b.bowler_name,
      runsBatter: b.runs_batter,
      runsExtras: b.runs_extras,
      extraType: b.extra_type,
      isWicket: b.is_wicket,
      wicketType: b.wicket_type,
    }));

  const fours = inningsBalls.filter((b) => b.runs_batter === 4).length;
  const sixes = inningsBalls.filter((b) => b.runs_batter === 6).length;

  const sortedBatters = [...scoreboard.batters].sort((a, b) => b.runs - a.runs);
  const sortedBowlers = [...scoreboard.bowlers].sort(
    (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded,
  );

  return {
    match,
    context: {
      matchId: match.slug,
      title: match.title,
      format: match.format,
      venue: match.venue,
      status: match.status,
      teamHome: match.team_home,
      teamAway: match.team_away,
      scoreboard,
      previousOverBalls,
      boundaries: {
        fours,
        sixes,
        totalBoundaries: fours + sixes,
      },
      topRunScorer: sortedBatters[0]
        ? {
            name: sortedBatters[0].name,
            runs: sortedBatters[0].runs,
            balls: sortedBatters[0].balls,
          }
        : null,
      topWicketTaker: sortedBowlers[0]
        ? {
            name: sortedBowlers[0].name,
            wickets: sortedBowlers[0].wickets,
            runsConceded: sortedBowlers[0].runsConceded,
            overs: sortedBowlers[0].overs,
          }
        : null,
      totalDeliveriesCommitted: inningsBalls.length,
    },
  };
}

export async function settlePredictions(params: {
  matchId: string;
  promptKey: string;
  winningChoice: string;
  rewardPoints?: number;
}): Promise<number> {
  const reward = params.rewardPoints ?? 100;
  const pool = requirePool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const { rows } = await client.query<{ user_id: string; outcome: string }>(
      `UPDATE public.predictions
       SET outcome = CASE WHEN choice = $3 THEN 'won' ELSE 'lost' END,
           points_awarded = CASE WHEN choice = $3 THEN $4 ELSE 0 END
       WHERE match_id = $1 AND prompt_key = $2 AND outcome = 'pending'
       RETURNING user_id, outcome`,
      [params.matchId, params.promptKey, params.winningChoice, reward],
    );

    const winners = rows.filter((r) => r.outcome === 'won').map((r) => r.user_id);
    if (winners.length > 0) {
      await client.query(
        `UPDATE public.profiles
         SET points = points + $1,
             updated_at = NOW()
         WHERE id = ANY($2::uuid[])`,
        [reward, winners],
      );
    }

    await client.query('COMMIT');
    return rows.length;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function createChatMessage(params: {
  matchId: string;
  userId: string;
  displayName: string;
  body: string;
}): Promise<PersistedChatMessage> {
  const pool = requirePool();
  const { rows } = await pool.query<PersistedChatMessage>(
    `INSERT INTO public.chat_messages (match_id, user_id, display_name, body, moderation_status)
     VALUES ($1, $2, $3, $4, 'approved')
     RETURNING id, match_id, user_id, display_name, body, moderation_status, created_at`,
    [params.matchId, params.userId, params.displayName, params.body],
  );
  return rows[0]!;
}

export async function listChatMessages(
  matchId: string,
  limit = 60,
  beforeIso?: string,
): Promise<PersistedChatMessage[]> {
  const pool = requirePool();
  const safeLimit = Math.min(200, Math.max(1, limit));

  if (beforeIso) {
    const { rows } = await pool.query<PersistedChatMessage>(
      `SELECT m.id, m.match_id, m.user_id, m.display_name,
              COALESCE(p.username, m.display_name) AS username,
              m.body, m.moderation_status, m.created_at
       FROM public.chat_messages m
       LEFT JOIN public.profiles p ON p.id = m.user_id
       WHERE m.match_id = $1
         AND m.moderation_status = 'approved'
         AND m.created_at < $2::timestamptz
       ORDER BY m.created_at DESC
       LIMIT $3`,
      [matchId, beforeIso, safeLimit],
    );
    return rows.reverse();
  }

  const { rows } = await pool.query<PersistedChatMessage>(
    `SELECT m.id, m.match_id, m.user_id, m.display_name,
            COALESCE(p.username, m.display_name) AS username,
            m.body, m.moderation_status, m.created_at
     FROM public.chat_messages m
     LEFT JOIN public.profiles p ON p.id = m.user_id
     WHERE m.match_id = $1
       AND m.moderation_status = 'approved'
     ORDER BY m.created_at DESC
     LIMIT $2`,
    [matchId, safeLimit],
  );
  return rows.reverse();
}

export async function deleteChatMessage(messageId: string): Promise<PersistedChatMessage | null> {
  const pool = requirePool();
  const { rows } = await pool.query<PersistedChatMessage>(
    `DELETE FROM public.chat_messages
     WHERE id = $1
     RETURNING id, match_id, user_id, display_name, body, created_at`,
    [messageId],
  );
  return rows[0] ?? null;
}

export async function getLeaderboard(
  options: { limit?: number; matchId?: string } = {},
): Promise<LeaderboardRow[]> {
  const pool = requirePool();
  const safeLimit = Math.min(100, Math.max(1, options.limit ?? 25));

  if (options.matchId) {
    const { rows } = await pool.query<LeaderboardRow>(
      `WITH stats AS (
         SELECT
           p.id,
           p.username,
           p.display_name,
           p.avatar_url,
           p.created_at,
           COALESCE(SUM(pr.points_awarded), 0)::int AS points,
           COUNT(pr.id)::int AS total_predictions,
           COUNT(pr.id) FILTER (WHERE pr.status = 'scored' OR pr.outcome IN ('won', 'lost'))::int AS total_settled,
           COUNT(pr.id) FILTER (WHERE pr.is_correct = TRUE OR pr.outcome = 'won')::int AS total_won
         FROM public.profiles p
         LEFT JOIN public.predictions pr
           ON pr.user_id = p.id AND pr.match_id = $1
         GROUP BY p.id
         HAVING COUNT(pr.id) > 0
       )
       SELECT
         RANK() OVER (ORDER BY points DESC, total_won DESC, created_at ASC)::int AS rank,
         id, username, display_name, avatar_url, points, total_predictions, total_settled, total_won,
         CASE
           WHEN total_settled = 0 THEN 0
           ELSE ROUND((total_won::numeric / total_settled::numeric) * 100, 1)::float8
         END AS accuracy_pct
       FROM stats
       ORDER BY rank ASC, created_at ASC
       LIMIT $2`,
      [options.matchId, safeLimit],
    );
    return rows;
  }

  const { rows } = await pool.query<LeaderboardRow>(
    `WITH stats AS (
       SELECT
         p.id,
         p.username,
         p.display_name,
         p.avatar_url,
         p.created_at,
         p.points::int AS points,
         COUNT(pr.id)::int AS total_predictions,
         COUNT(pr.id) FILTER (WHERE pr.status = 'scored' OR pr.outcome IN ('won', 'lost'))::int AS total_settled,
         COUNT(pr.id) FILTER (WHERE pr.is_correct = TRUE OR pr.outcome = 'won')::int AS total_won
       FROM public.profiles p
       LEFT JOIN public.predictions pr ON pr.user_id = p.id
       GROUP BY p.id
     )
     SELECT
       RANK() OVER (ORDER BY points DESC, total_won DESC, created_at ASC)::int AS rank,
       id, username, display_name, avatar_url, points, total_predictions, total_settled, total_won,
       CASE
         WHEN total_settled = 0 THEN 0
         ELSE ROUND((total_won::numeric / total_settled::numeric) * 100, 1)::float8
       END AS accuracy_pct
     FROM stats
     ORDER BY rank ASC, created_at ASC
     LIMIT $1`,
    [safeLimit],
  );
  return rows;
}
