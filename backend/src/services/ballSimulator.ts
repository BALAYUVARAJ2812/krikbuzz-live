import { env } from '../config/env';
import {
  ensureDemoMatch,
  formatOvers,
  persistBallAndUpdateMatch,
  resetDemoMatch,
  type DemoMatchState,
  type PersistedBall,
  type PersistedMatch,
} from '../db/repository';
import { wsHub } from './wsHub';

const DEMO_MATCH_SLUG = 'demo';
const BATTERS = ['R. Verma', 'H. Nair', 'Y. Jaiswal', 'S. Iyer', 'K. Rahul'];
const BOWLERS = ['M. Starc', 'P. Cummins', 'J. Hazlewood', 'A. Zampa'];

interface GeneratedDelivery {
  runsBatter: number;
  runsExtras: number;
  extraType: PersistedBall['extra_type'];
  isWicket: boolean;
  wicketType: string | null;
  label: string;
  commentary: string;
}

function generateDelivery(overNumber: number, ballNumber: number, batter: string, bowler: string): GeneratedDelivery {
  const roll = Math.random();

  if (roll < 0.06) {
    return {
      runsBatter: 0,
      runsExtras: 0,
      extraType: null,
      isWicket: true,
      wicketType: 'caught',
      label: 'W',
      commentary: `${overNumber}.${ballNumber} WICKET! ${batter} holes out to deep mid-wicket off ${bowler}.`,
    };
  }
  if (roll < 0.16) {
    return {
      runsBatter: 6,
      runsExtras: 0,
      extraType: null,
      isWicket: false,
      wicketType: null,
      label: '6',
      commentary: `${overNumber}.${ballNumber} SIX! ${batter} launches ${bowler} high over long-on.`,
    };
  }
  if (roll < 0.32) {
    return {
      runsBatter: 4,
      runsExtras: 0,
      extraType: null,
      isWicket: false,
      wicketType: null,
      label: '4',
      commentary: `${overNumber}.${ballNumber} FOUR! Crisp timing through the covers by ${batter}.`,
    };
  }
  if (roll < 0.45) {
    return {
      runsBatter: 2,
      runsExtras: 0,
      extraType: null,
      isWicket: false,
      wicketType: null,
      label: '2',
      commentary: `${overNumber}.${ballNumber} Two runs taken into the outfield off ${bowler}.`,
    };
  }
  if (roll < 0.72) {
    return {
      runsBatter: 1,
      runsExtras: 0,
      extraType: null,
      isWicket: false,
      wicketType: null,
      label: '1',
      commentary: `${overNumber}.${ballNumber} Single rotated smartly by ${batter}.`,
    };
  }
  return {
    runsBatter: 0,
    runsExtras: 0,
    extraType: null,
    isWicket: false,
    wicketType: null,
    label: '0',
    commentary: `${overNumber}.${ballNumber} Dot ball — tight line from ${bowler}.`,
  };
}

export interface SimulatorStatus {
  matchSlug: string;
  running: boolean;
  intervalMs: number;
  lastTickAt: string | null;
  lastError: string | null;
  connectedClients: number;
}

class BallSimulator {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private ticking = false;
  private lastTickAt: string | null = null;
  private lastError: string | null = null;

  public getStatus(): SimulatorStatus {
    return {
      matchSlug: DEMO_MATCH_SLUG,
      running: this.running,
      intervalMs: env.SIMULATOR_INTERVAL_MS,
      lastTickAt: this.lastTickAt,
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
    console.log(`[simulator] Started demo match '${DEMO_MATCH_SLUG}' (${env.SIMULATOR_INTERVAL_MS}ms interval)`);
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
    this.lastError = null;
    wsHub.broadcastToMatch(DEMO_MATCH_SLUG, 'match:reset', { match: resetMatch });
    return resetMatch;
  }

  /**
   * Generates ONE ball, persists it atomically inside PostgreSQL FIRST,
   * and broadcasts over WebSocket ONLY after persistence succeeds.
   */
  public async tick(): Promise<{ ball: PersistedBall; match: PersistedMatch; duplicate: boolean } | null> {
    if (this.ticking) return null;
    this.ticking = true;

    try {
      const match = await ensureDemoMatch();
      const state = match.state_json;

      if (match.status === 'completed' || state.legalBalls >= 120 || state.wickets >= 10) {
        const restarted = await resetDemoMatch(match.id);
        wsHub.broadcastToMatch(DEMO_MATCH_SLUG, 'match:reset', { match: restarted });
        this.lastTickAt = new Date().toISOString();
        this.lastError = null;
        return null;
      }

      const nextLegalBallIndex = state.legalBalls + 1;
      const overNumber = Math.floor(state.legalBalls / 6);
      const ballNumber = (state.legalBalls % 6) + 1;

      const batter = BATTERS[state.wickets % BATTERS.length] ?? 'R. Verma';
      const bowler = BOWLERS[overNumber % BOWLERS.length] ?? 'M. Starc';
      const delivery = generateDelivery(overNumber, ballNumber, batter, bowler);

      const runs = state.runs + delivery.runsBatter + delivery.runsExtras;
      const wickets = state.wickets + (delivery.isWicket ? 1 : 0);
      const ballsRemaining = Math.max(0, 120 - nextLegalBallIndex);
      const runsNeeded = Math.max(0, state.target - runs);
      const runRate = Number(((runs / nextLegalBallIndex) * 6).toFixed(2));
      const requiredRunRate =
        ballsRemaining > 0 ? Number(((runsNeeded / ballsRemaining) * 6).toFixed(2)) : 0;

      const isCompleted = runs >= state.target || wickets >= 10 || nextLegalBallIndex >= 120;
      const nextStatus: PersistedMatch['status'] = isCompleted ? 'completed' : 'live';

      const statusLine = isCompleted
        ? runs >= state.target
          ? `${state.battingTeam} won by ${10 - wickets} wickets`
          : `${state.bowlingTeam} defended by ${runsNeeded} runs`
        : `${state.battingTeam} need ${runsNeeded} runs from ${ballsRemaining} balls`;

      const nextState: DemoMatchState = {
        ...state,
        runs,
        wickets,
        legalBalls: nextLegalBallIndex,
        overs: formatOvers(nextLegalBallIndex),
        runRate,
        requiredRunRate,
        runsNeeded,
        ballsRemaining,
        lastBallLabel: delivery.label,
        statusLine,
      };

      // Persistence gate: NEVER broadcast before PostgreSQL commit succeeds.
      const saved = await persistBallAndUpdateMatch(match.id, {
        innings: state.innings,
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
        nextState,
        nextStatus,
      });

      this.lastTickAt = new Date().toISOString();
      this.lastError = null;

      if (!saved.duplicate) {
        wsHub.broadcastToMatch(DEMO_MATCH_SLUG, 'match:ball', {
          ball: saved.ball,
          match: saved.match,
        });
      }

      return saved;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Simulator persistence failed.';
      this.lastError = message;
      console.error(`[simulator] DB persistence error (ball NOT broadcast): ${message}`);
      return null;
    } finally {
      this.ticking = false;
    }
  }
}

export const ballSimulator = new BallSimulator();
