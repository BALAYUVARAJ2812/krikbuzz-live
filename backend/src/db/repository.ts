import { AppError } from '../middleware/errorHandler';
import { getDatabasePool, isDatabaseConfigured } from './pool';

export interface DemoMatchState {
  runs: number;
  wickets: number;
  legalBalls: number;
  innings: number;
  target: number;
  overs: string;
  runRate: number;
  requiredRunRate: number;
  runsNeeded: number;
  ballsRemaining: number;
  battingTeam: string;
  bowlingTeam: string;
  lastBallLabel: string;
  statusLine: string;
}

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
  state_json: DemoMatchState;
  started_at: string | null;
  updated_at: string;
}

export interface PersistedBall {
  id: string;
  match_id: string;
  innings: number;
  over_number: number;
  ball_number: number;
  batter_name: string;
  bowler_name: string;
  runs_batter: number;
  runs_extras: number;
  extra_type: 'wide' | 'no_ball' | 'bye' | 'leg_bye' | 'penalty' | null;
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
  body: string;
  created_at: string;
}

export interface PersistedPrediction {
  id: string;
  match_id: string;
  user_id: string;
  prompt_key: string;
  choice: string;
  outcome: 'pending' | 'won' | 'lost' | 'void';
  points_awarded: number;
  created_at: string;
}

export const INITIAL_DEMO_STATE: DemoMatchState = {
  runs: 0,
  wickets: 0,
  legalBalls: 0,
  innings: 1,
  target: 185,
  overs: '0.0',
  runRate: 0,
  requiredRunRate: 9.25,
  runsNeeded: 185,
  ballsRemaining: 120,
  battingTeam: 'IND',
  bowlingTeam: 'AUS',
  lastBallLabel: 'Ready',
  statusLine: 'Demo match ready to start',
};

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

export function formatOvers(legalBalls: number): string {
  const completedOvers = Math.floor(legalBalls / 6);
  const ballsInOver = legalBalls % 6;
  return `${completedOvers}.${ballsInOver}`;
}

export async function ensureDemoMatch(): Promise<PersistedMatch> {
  const pool = requirePool();

  await pool.query(
    `INSERT INTO public.matches (slug, title, format, team_home, team_away, venue, status, is_demo, state_json, started_at)
     VALUES ($1, $2, 'T20', 'India', 'Australia', 'M. Chinnaswamy Stadium, Bengaluru', 'live', TRUE, $3::jsonb, NOW())
     ON CONFLICT (slug) DO NOTHING`,
    ['demo', 'India vs Australia — Always-Live Demo T20', JSON.stringify(INITIAL_DEMO_STATE)],
  );

  const { rows } = await pool.query<PersistedMatch>(
    `SELECT id, slug, title, format, team_home, team_away, venue, status, is_demo, state_json, started_at, updated_at
     FROM public.matches
     WHERE slug = $1
     LIMIT 1`,
    ['demo'],
  );

  if (!rows[0]) {
    throw new AppError('Failed to initialize demo match record.', 500, 'DEMO_MATCH_ERROR');
  }

  return rows[0];
}

export async function listMatches(): Promise<PersistedMatch[]> {
  const pool = requirePool();
  const { rows } = await pool.query<PersistedMatch>(
    `SELECT id, slug, title, format, team_home, team_away, venue, status, is_demo, state_json, started_at, updated_at
     FROM public.matches
     ORDER BY is_demo DESC, created_at DESC`,
  );
  return rows;
}

export async function getMatchBySlug(slug: string): Promise<PersistedMatch | null> {
  const pool = requirePool();
  const { rows } = await pool.query<PersistedMatch>(
    `SELECT id, slug, title, format, team_home, team_away, venue, status, is_demo, state_json, started_at, updated_at
     FROM public.matches
     WHERE slug = $1
     LIMIT 1`,
    [slug],
  );
  return rows[0] ?? null;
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
     RETURNING id, slug, title, format, team_home, team_away, venue, status, is_demo, state_json, started_at, updated_at`,
    [slug, updates.status ?? null, updates.venue ?? null, updates.title ?? null],
  );
  return rows[0] ?? null;
}

export async function listBallsForMatch(matchId: string, limit = 120): Promise<PersistedBall[]> {
  const pool = requirePool();
  const { rows } = await pool.query<PersistedBall>(
    `SELECT id, match_id, innings, over_number, ball_number, batter_name, bowler_name,
            runs_batter, runs_extras, extra_type, is_wicket, wicket_type, commentary, created_at
     FROM public.balls
     WHERE match_id = $1
     ORDER BY innings ASC, over_number ASC, ball_number ASC
     LIMIT $2`,
    [matchId, Math.min(300, Math.max(1, limit))],
  );
  return rows;
}

export interface NewBallInput {
  innings: number;
  overNumber: number;
  ballNumber: number;
  batterName: string;
  bowlerName: string;
  runsBatter: number;
  runsExtras: number;
  extraType: PersistedBall['extra_type'];
  isWicket: boolean;
  wicketType: string | null;
  commentary: string;
  nextState: DemoMatchState;
  nextStatus: PersistedMatch['status'];
}

/**
 * Atomic transaction: persists the ball (deduplicating via UNIQUE constraint)
 * and updates the match score ONLY if the ball insert succeeded.
 */
export async function persistBallAndUpdateMatch(
  matchId: string,
  input: NewBallInput,
): Promise<{ ball: PersistedBall; match: PersistedMatch; duplicate: boolean }> {
  const pool = requirePool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const insertResult = await client.query<PersistedBall>(
      `INSERT INTO public.balls (
         match_id, innings, over_number, ball_number, batter_name, bowler_name,
         runs_batter, runs_extras, extra_type, is_wicket, wicket_type, commentary
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       ON CONFLICT (match_id, innings, over_number, ball_number) DO NOTHING
       RETURNING id, match_id, innings, over_number, ball_number, batter_name, bowler_name,
                 runs_batter, runs_extras, extra_type, is_wicket, wicket_type, commentary, created_at`,
      [
        matchId,
        input.innings,
        input.overNumber,
        input.ballNumber,
        input.batterName,
        input.bowlerName,
        input.runsBatter,
        input.runsExtras,
        input.extraType,
        input.isWicket,
        input.wicketType,
        input.commentary,
      ],
    );

    if (!insertResult.rows[0]) {
      const existingBall = await client.query<PersistedBall>(
        `SELECT id, match_id, innings, over_number, ball_number, batter_name, bowler_name,
                runs_batter, runs_extras, extra_type, is_wicket, wicket_type, commentary, created_at
         FROM public.balls
         WHERE match_id = $1 AND innings = $2 AND over_number = $3 AND ball_number = $4
         LIMIT 1`,
        [matchId, input.innings, input.overNumber, input.ballNumber],
      );
      const currentMatch = await client.query<PersistedMatch>(
        `SELECT id, slug, title, format, team_home, team_away, venue, status, is_demo, state_json, started_at, updated_at
         FROM public.matches WHERE id = $1`,
        [matchId],
      );
      await client.query('COMMIT');
      return {
        ball: existingBall.rows[0]!,
        match: currentMatch.rows[0]!,
        duplicate: true,
      };
    }

    const matchResult = await client.query<PersistedMatch>(
      `UPDATE public.matches
       SET state_json = $2::jsonb,
           status = $3,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, slug, title, format, team_home, team_away, venue, status, is_demo, state_json, started_at, updated_at`,
      [matchId, JSON.stringify(input.nextState), input.nextStatus],
    );

    await client.query('COMMIT');
    return {
      ball: insertResult.rows[0],
      match: matchResult.rows[0]!,
      duplicate: false,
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
       SET state_json = $2::jsonb,
           status = 'live',
           started_at = NOW(),
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, slug, title, format, team_home, team_away, venue, status, is_demo, state_json, started_at, updated_at`,
      [matchId, JSON.stringify(INITIAL_DEMO_STATE)],
    );
    await client.query('COMMIT');
    return rows[0]!;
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
    throw new AppError('This prediction is already settled and cannot be modified.', 409, 'PREDICTION_LOCKED');
  }

  return rows[0];
}

export async function listUserPredictions(
  matchId: string,
  userId: string,
): Promise<PersistedPrediction[]> {
  const pool = requirePool();
  const { rows } = await pool.query<PersistedPrediction>(
    `SELECT id, match_id, user_id, prompt_key, choice, outcome, points_awarded, created_at
     FROM public.predictions
     WHERE match_id = $1 AND user_id = $2
     ORDER BY created_at DESC`,
    [matchId, userId],
  );
  return rows;
}

/**
 * Scores pending predictions for a completed prompt inside a transaction
 * and updates profiles.points strictly from persisted outcomes.
 */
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
    `INSERT INTO public.chat_messages (match_id, user_id, display_name, body)
     VALUES ($1, $2, $3, $4)
     RETURNING id, match_id, user_id, display_name, body, created_at`,
    [params.matchId, params.userId, params.displayName, params.body],
  );
  return rows[0]!;
}

export async function listChatMessages(
  matchId: string,
  limit = 60,
): Promise<PersistedChatMessage[]> {
  const pool = requirePool();
  const { rows } = await pool.query<PersistedChatMessage>(
    `SELECT id, match_id, user_id, display_name, body, created_at
     FROM public.chat_messages
     WHERE match_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [matchId, Math.min(200, Math.max(1, limit))],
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

export async function getLeaderboard(limit = 25) {
  const pool = requirePool();
  const { rows } = await pool.query(
    `SELECT
       p.id,
       p.username,
       p.display_name,
       p.avatar_url,
       p.points,
       COUNT(pr.id) FILTER (WHERE pr.outcome IN ('won', 'lost'))::int AS total_settled,
       COUNT(pr.id) FILTER (WHERE pr.outcome = 'won')::int AS total_won,
       CASE
         WHEN COUNT(pr.id) FILTER (WHERE pr.outcome IN ('won', 'lost')) = 0 THEN 0
         ELSE ROUND(
           (COUNT(pr.id) FILTER (WHERE pr.outcome = 'won')::numeric /
            COUNT(pr.id) FILTER (WHERE pr.outcome IN ('won', 'lost'))::numeric) * 100,
           1
         )
       END AS accuracy_pct
     FROM public.profiles p
     LEFT JOIN public.predictions pr ON pr.user_id = p.id
     GROUP BY p.id
     ORDER BY p.points DESC, accuracy_pct DESC, p.created_at ASC
     LIMIT $1`,
    [Math.min(100, Math.max(1, limit))],
  );
  return rows;
}
