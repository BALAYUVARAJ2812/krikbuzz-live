import { env } from '../config/env';
import {
  commitDeliveryTransaction,
  ensureDemoMatch,
  getGroundedMatchContext,
  getInningsSummary,
  getLeaderboard,
  resetDemoMatch,
  saveBallCommentary,
  saveInningsSummary,
  type PersistedBall,
  type PersistedMatch,
} from '../db/repository';
import { generateBallCommentary, generateInningsHighlights } from './aiCricket';
import { sendWicketPushNotification } from './pushService';
import type { ComputedScoreboard, ExtraType } from './cricketScoring';
import { wsHub } from './wsHub';

const DEMO_MATCH_SLUG = 'demo';
const MAX_BALLS_PER_INNINGS = 120; // T20 format
const BATTERS_BY_TEAM: Record<string, string[]> = {
  IND: ['Y. Jaiswal', 'A. Sharma', 'R. Verma', 'S. Yadav', 'S. Iyer', 'H. Nair', 'R. Pant', 'A. Patel', 'K. Yadav', 'J. Bumrah', 'A. Singh'],
  AUS: ['T. Head', 'M. Marsh', 'J. Inglis', 'G. Maxwell', 'T. David', 'M. Stoinis', 'P. Cummins', 'M. Starc', 'A. Zampa', 'J. Hazlewood', 'N. Ellis'],
};
const BOWLERS_BY_TEAM: Record<string, string[]> = {
  AUS: ['M. Starc', 'J. Hazlewood', 'P. Cummins', 'A. Zampa', 'G. Maxwell'],
  IND: ['J. Bumrah', 'A. Singh', 'K. Yadav', 'A. Patel', 'H. Pandya'],
};

interface GeneratedDelivery {
  runsBatter: number;
  runsExtras: number;
  extraType: ExtraType;
  isWicket: boolean;
  wicketType: string | null;
  commentary: string;
}

function generateDelivery(
  overNumber: number,
  ballNumber: number,
  batter: string,
  bowler: string,
): GeneratedDelivery {
  const roll = Math.random();
  const ref = `${overNumber}.${ballNumber}`;

  if (roll < 0.05) {
    return {
      runsBatter: 0,
      runsExtras: 1,
      extraType: 'wide',
      isWicket: false,
      wicketType: null,
      commentary: `${ref} Wide! ${bowler} drifts outside off tramline to ${batter}.`,
    };
  }
  if (roll < 0.08) {
    const offBat = Math.random() < 0.4 ? 1 : 0;
    return {
      runsBatter: offBat,
      runsExtras: 1,
      extraType: 'no_ball',
      isWicket: false,
      wicketType: null,
      commentary: `${ref} No-ball! ${bowler} oversteps — free hit coming up!`,
    };
  }
  if (roll < 0.11) {
    return {
      runsBatter: 0,
      runsExtras: 1,
      extraType: 'bye',
      isWicket: false,
      wicketType: null,
      commentary: `${ref} 1 bye! Beats bat and keeper, stolen single.`,
    };
  }
  if (roll < 0.14) {
    const lb = Math.random() < 0.35 ? 2 : 1;
    return {
      runsBatter: 0,
      runsExtras: lb,
      extraType: 'leg_bye',
      isWicket: false,
      wicketType: null,
      commentary: `${ref} ${lb} leg bye${lb > 1 ? 's' : ''} off ${batter}'s pad into the gap.`,
    };
  }
  if (roll < 0.19) {
    const dismissal = Math.random() < 0.2 ? 'run_out' : Math.random() < 0.5 ? 'bowled' : 'caught';
    return {
      runsBatter: 0,
      runsExtras: 0,
      extraType: null,
      isWicket: true,
      wicketType: dismissal,
      commentary: `${ref} WICKET (${dismissal})! ${batter} departs off ${bowler}!`,
    };
  }
  if (roll < 0.28) {
    return {
      runsBatter: 6,
      runsExtras: 0,
      extraType: null,
      isWicket: false,
      wicketType: null,
      commentary: `${ref} SIX! ${batter} launches ${bowler} clean over long-on.`,
    };
  }
  if (roll < 0.42) {
    return {
      runsBatter: 4,
      runsExtras: 0,
      extraType: null,
      isWicket: false,
      wicketType: null,
      commentary: `${ref} FOUR! Crisp drive through the covers by ${batter}.`,
    };
  }
  if (roll < 0.46) {
    return {
      runsBatter: 3,
      runsExtras: 0,
      extraType: null,
      isWicket: false,
      wicketType: null,
      commentary: `${ref} Three runs! Superb chase and relay in the deep.`,
    };
  }
  if (roll < 0.58) {
    return {
      runsBatter: 2,
      runsExtras: 0,
      extraType: null,
      isWicket: false,
      wicketType: null,
      commentary: `${ref} Two runs taken comfortably into the outfield.`,
    };
  }
  if (roll < 0.80) {
    return {
      runsBatter: 1,
      runsExtras: 0,
      extraType: null,
      isWicket: false,
      wicketType: null,
      commentary: `${ref} Single rotated cleanly by ${batter}.`,
    };
  }
  return {
    runsBatter: 0,
    runsExtras: 0,
    extraType: null,
    isWicket: false,
    wicketType: null,
    commentary: `${ref} Dot ball — disciplined line from ${bowler}.`,
  };
}

export interface SimulatorStatus {
  matchId: string;
  running: boolean;
  intervalMs: number;
  lastTickAt: string | null;
  lastSequence: number;
  lastError: string | null;
  connectedClients: number;
}

class BallSimulator {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private ticking = false;
  private lastTickAt: string | null = null;
  private lastSequence = 0;
  private lastError: string | null = null;

  public getStatus(): SimulatorStatus {
    return {
      matchId: DEMO_MATCH_SLUG,
      running: this.running,
      intervalMs: env.SIMULATOR_INTERVAL_MS,
      lastTickAt: this.lastTickAt,
      lastSequence: this.lastSequence,
      lastError: this.lastError,
      connectedClients: wsHub.getConnectedCount(),
    };
  }

  public start(): SimulatorStatus {
    if (this.running) return this.getStatus();

    this.running = true;
    this.lastError = null;
    this.timer = setInterval(() => {
      void this.tick();
    }, env.SIMULATOR_INTERVAL_MS);

    wsHub.broadcastAll('simulator:status', this.getStatus());
    console.log(
      `[simulator] Started demo match '${DEMO_MATCH_SLUG}' (${env.SIMULATOR_INTERVAL_MS}ms interval)`,
    );
    return this.getStatus();
  }

  public stop(): SimulatorStatus {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.running = false;
    wsHub.broadcastAll('simulator:status', this.getStatus());
    console.log(`[simulator] Stopped demo match '${DEMO_MATCH_SLUG}'`);
    return this.getStatus();
  }

  public async reset(): Promise<PersistedMatch> {
    const match = await ensureDemoMatch();
    const resetMatch = await resetDemoMatch(match.id);
    this.lastSequence = 0;
    this.lastError = null;

    wsHub.broadcastToMatch(
      DEMO_MATCH_SLUG,
      'match:status',
      { status: 'live', reason: 'reset', scoreboard: resetMatch.state_json },
      0,
    );
    wsHub.broadcastToMatch(
      DEMO_MATCH_SLUG,
      'score:update',
      { scoreboard: resetMatch.state_json, status: 'live' },
      0,
    );
    return resetMatch;
  }

  /**
   * Generates one realistic delivery, commits it atomically with a monotonic sequence number
   * via PostgreSQL (`FOR UPDATE` row lock), computes scoreboard via centralized `cricketScoring`,
   * and broadcasts standardized Phase 4 WS events ONLY after commit succeeds.
   */
  public async tick(): Promise<{
    ball: PersistedBall;
    match: PersistedMatch;
    scoreboard: ComputedScoreboard;
  } | null> {
    if (this.ticking) return null;
    this.ticking = true;

    try {
      const match = await ensureDemoMatch();
      const state = match.state_json;
      this.lastSequence = match.last_sequence;

      // Determine innings transition safely from committed DB state (restart-safe)
      let innings = state?.innings || 1;
      let battingTeam = state?.battingTeam || 'IND';
      let bowlingTeam = state?.bowlingTeam || 'AUS';
      let target: number | null = state?.target ?? null;
      let legalBalls = state?.legalBalls ?? 0;
      let wickets = state?.wickets ?? 0;

      if (match.status === 'completed') {
        const restarted = await resetDemoMatch(match.id);
        this.lastSequence = 0;
        this.lastTickAt = new Date().toISOString();
        this.lastError = null;
        wsHub.broadcastToMatch(
          DEMO_MATCH_SLUG,
          'match:status',
          { status: 'live', reason: 'new_match', scoreboard: restarted.state_json },
          0,
        );
        return null;
      }

      if (match.status === 'innings_break' && innings === 1) {
        innings = 2;
        battingTeam = state?.bowlingTeam || 'AUS';
        bowlingTeam = state?.battingTeam || 'IND';
        target = (state?.totalRuns ?? 0) + 1;
        legalBalls = 0;
        wickets = 0;
      }

      const overNumber = Math.floor(legalBalls / 6);
      const ballNumber = (legalBalls % 6) + 1;
      const batters = BATTERS_BY_TEAM[battingTeam] ?? BATTERS_BY_TEAM.IND!;
      const bowlers = BOWLERS_BY_TEAM[bowlingTeam] ?? BOWLERS_BY_TEAM.AUS!;

      const batter = batters[Math.min(wickets, batters.length - 1)] ?? batters[0]!;
      const bowler = bowlers[overNumber % bowlers.length] ?? bowlers[0]!;

      const delivery = generateDelivery(overNumber, ballNumber, batter, bowler);

      // Persistence gate: commit atomically FIRST, broadcast ONLY after DB commit succeeds.
      const committed = await commitDeliveryTransaction(match.id, {
        innings,
        overNumber,
        ballNumber,
        batterName: batter,
        bowlerName: bowler,
        runsBatter: delivery.runsBatter,
        runsExtras: delivery.runsExtras,
        extraType: delivery.extraType,
        isWicket: delivery.isWicket,
        wicketType: delivery.wicketType,
        commentary: delivery.commentary,
        battingTeam,
        bowlingTeam,
        target,
        maxBalls: MAX_BALLS_PER_INNINGS,
      });

      this.lastSequence = committed.ball.sequence_number;
      this.lastTickAt = new Date().toISOString();
      this.lastError = null;

      const seq = committed.ball.sequence_number;

      wsHub.broadcastToMatch(
        DEMO_MATCH_SLUG,
        'ball:new',
        { ball: committed.ball, replayed: false },
        seq,
      );
      wsHub.broadcastToMatch(
        DEMO_MATCH_SLUG,
        'score:update',
        { scoreboard: committed.scoreboard, status: committed.match.status },
        seq,
      );
      wsHub.broadcastToMatch(
        DEMO_MATCH_SLUG,
        'match:update',
        { match: committed.match, ball: committed.ball, scoreboard: committed.scoreboard },
        seq,
      );

      if (committed.match.status !== match.status) {
        wsHub.broadcastToMatch(
          DEMO_MATCH_SLUG,
          'match:status',
          { status: committed.match.status, scoreboard: committed.scoreboard },
          seq,
        );
      }

      if (committed.lockedOver) {
        wsHub.broadcastToMatch(DEMO_MATCH_SLUG, 'prediction:locked', committed.lockedOver, seq);
      }

      if (committed.scoredOver) {
        wsHub.broadcastToMatch(DEMO_MATCH_SLUG, 'prediction:scored', committed.scoredOver, seq);
        try {
          const [matchLeaderboard, overallLeaderboard] = await Promise.all([
            getLeaderboard({ limit: 25, matchId: committed.match.id }),
            getLeaderboard({ limit: 25 }),
          ]);
          wsHub.broadcastToMatch(
            DEMO_MATCH_SLUG,
            'leaderboard:update',
            { matchSlug: DEMO_MATCH_SLUG, matchLeaderboard, overallLeaderboard },
            seq,
          );
        } catch {
          // Non-fatal: predictions are already safely scored in PostgreSQL
        }
      }

      // Non-blocking AI commentary & innings summary (never delays live scoreboard/WS)
      void this.processPostCommitAi(committed.match, committed.ball, committed.scoreboard);

      // Non-blocking Web Push ONLY when a wicket falls
      if (committed.ball.is_wicket) {
        void sendWicketPushNotification({
          match: committed.match,
          ball: committed.ball,
          scoreboard: committed.scoreboard,
        }).catch(() => {});
      }

      return committed;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Simulator persistence failed.';
      this.lastError = message;
      console.error(`[simulator] DB persistence error (ball NOT broadcast): ${message}`);
      return null;
    } finally {
      this.ticking = false;
    }
  }

  private async processPostCommitAi(
    match: PersistedMatch,
    ball: PersistedBall,
    scoreboard: ComputedScoreboard,
  ): Promise<void> {
    try {
      const generated = await generateBallCommentary({ ball, match, scoreboard });
      if (generated) {
        const saved = await saveBallCommentary({
          matchId: match.id,
          ballId: ball.id,
          sequenceNumber: ball.sequence_number,
          commentaryText: generated.text,
          modelName: generated.model,
        });
        if (saved) {
          wsHub.broadcastToMatch(
            match.slug,
            'commentary:new',
            {
              ...saved,
              over_number: ball.over_number,
              ball_number: ball.ball_number,
              batter_name: ball.batter_name,
              bowler_name: ball.bowler_name,
              runs_batter: ball.runs_batter,
              runs_extras: ball.runs_extras,
              extra_type: ball.extra_type,
              is_wicket: ball.is_wicket,
            },
            ball.sequence_number,
          );
        }
      }

      // Generate 3-highlight summary when an innings finishes (preventing duplicates via DB UNIQUE)
      if (scoreboard.status === 'innings_break' || scoreboard.status === 'completed') {
        const existingSummary = await getInningsSummary(match.id, scoreboard.innings);
        if (!existingSummary) {
          const { context } = await getGroundedMatchContext(match.slug, scoreboard.innings);
          const aiSummary = await generateInningsHighlights(context);
          if (aiSummary) {
            const savedSummary = await saveInningsSummary({
              matchId: match.id,
              innings: scoreboard.innings,
              highlights: aiSummary.highlights,
              modelName: aiSummary.model,
            });
            if (savedSummary) {
              wsHub.broadcastToMatch(
                match.slug,
                'innings:summary',
                savedSummary,
                ball.sequence_number,
              );
            }
          }
        }
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Post-commit AI processing error';
      console.warn(`[simulator-ai] Non-fatal AI error: ${msg}`);
    }
  }
}

export const ballSimulator = new BallSimulator();
