export type ExtraType = 'wide' | 'no_ball' | 'bye' | 'leg_bye' | 'penalty' | null;

export interface DeliveryRecord {
  sequenceNumber: number;
  innings: number;
  overNumber: number;
  ballNumber: number;
  batterName: string;
  bowlerName: string;
  runsBatter: number;
  runsExtras: number;
  extraType: ExtraType;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
  commentary?: string | null;
}

export interface ExtrasBreakdown {
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
  penalties: number;
  total: number;
}

export interface BatterStats {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissal: string | null;
}

export interface BowlerStats {
  name: string;
  legalBalls: number;
  overs: string;
  runsConceded: number;
  wickets: number;
  economy: number;
}

export interface ComputedScoreboard {
  innings: number;
  totalRuns: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  target: number | null;
  requiredRunRate: number | null;
  runsNeeded: number | null;
  ballsRemaining: number;
  maxBalls: number;
  extras: ExtrasBreakdown;
  batters: BatterStats[];
  bowlers: BowlerStats[];
  lastSequence: number;
  lastBallLabel: string;
  status: 'live' | 'innings_break' | 'completed';
  statusLine: string;
  battingTeam: string;
  bowlingTeam: string;
}

/**
 * Single source of truth for cricket legality rules:
 * - wides & no-balls are NOT legal deliveries (do NOT increment legal-ball count)
 * - byes, leg-byes, penalties, normal runs, and standard dismissals ARE legal deliveries
 */
export function isLegalDelivery(extraType: ExtraType): boolean {
  return extraType !== 'wide' && extraType !== 'no_ball';
}

/**
 * Converts legal ball count to cricket over notation (e.g., 14 legal balls -> "2.2").
 */
export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const completedOvers = Math.floor(safeBalls / 6);
  const ballsInOver = safeBalls % 6;
  return `${completedOvers}.${ballsInOver}`;
}

/**
 * Calculates run rate given total runs and legal balls bowled.
 */
export function calculateRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs / legalBalls) * 6).toFixed(2));
}

/**
 * Formats a concise ball badge label (e.g., "0", "4", "6", "W", "WD", "NB", "1B", "2LB").
 */
export function formatDeliveryLabel(delivery: {
  runsBatter: number;
  runsExtras: number;
  extraType: ExtraType;
  isWicket: boolean;
}): string {
  if (delivery.isWicket) return 'W';
  if (delivery.extraType === 'wide') {
    return delivery.runsExtras > 1 ? `${delivery.runsExtras}WD` : 'WD';
  }
  if (delivery.extraType === 'no_ball') {
    const total = delivery.runsBatter + delivery.runsExtras;
    return total > 1 ? `${total}NB` : 'NB';
  }
  if (delivery.extraType === 'bye') return `${delivery.runsExtras}B`;
  if (delivery.extraType === 'leg_bye') return `${delivery.runsExtras}LB`;
  if (delivery.extraType === 'penalty') return `${delivery.runsExtras}P`;
  return String(delivery.runsBatter);
}

/**
 * Centralized cricket scoring engine.
 * Computes total runs, wickets, overs, legal balls, run rate, extras, batting, and bowling
 * purely from committed delivery records — never duplicated across modules.
 */
export function computeInningsScoreboard(params: {
  deliveries: DeliveryRecord[];
  innings: number;
  battingTeam: string;
  bowlingTeam: string;
  maxBalls?: number;
  target?: number | null;
}): ComputedScoreboard {
  const maxBalls = params.maxBalls ?? 120;
  const target = params.target ?? null;

  const extras: ExtrasBreakdown = {
    wides: 0,
    noBalls: 0,
    byes: 0,
    legByes: 0,
    penalties: 0,
    total: 0,
  };

  const batterMap = new Map<string, BatterStats>();
  const bowlerMap = new Map<string, BowlerStats>();

  let totalRuns = 0;
  let wickets = 0;
  let legalBalls = 0;
  let lastSequence = 0;
  let lastBallLabel = 'Ready';

  const getBatter = (name: string): BatterStats => {
    let entry = batterMap.get(name);
    if (!entry) {
      entry = { name, runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: 0, isOut: false, dismissal: null };
      batterMap.set(name, entry);
    }
    return entry;
  };

  const getBowler = (name: string): BowlerStats => {
    let entry = bowlerMap.get(name);
    if (!entry) {
      entry = { name, legalBalls: 0, overs: '0.0', runsConceded: 0, wickets: 0, economy: 0 };
      bowlerMap.set(name, entry);
    }
    return entry;
  };

  const sorted = [...params.deliveries]
    .filter((d) => d.innings === params.innings)
    .sort((a, b) => a.sequenceNumber - b.sequenceNumber);

  for (const d of sorted) {
    const legal = isLegalDelivery(d.extraType);
    const deliveryRuns = d.runsBatter + d.runsExtras;

    totalRuns += deliveryRuns;
    lastSequence = Math.max(lastSequence, d.sequenceNumber);
    lastBallLabel = formatDeliveryLabel(d);

    // Track extras breakdown accurately
    if (d.extraType === 'wide') extras.wides += d.runsExtras;
    else if (d.extraType === 'no_ball') extras.noBalls += d.runsExtras;
    else if (d.extraType === 'bye') extras.byes += d.runsExtras;
    else if (d.extraType === 'leg_bye') extras.legByes += d.runsExtras;
    else if (d.extraType === 'penalty') extras.penalties += d.runsExtras;
    extras.total += d.runsExtras;

    // Legal ball progression (wides and no-balls never increment legalBalls)
    if (legal) {
      legalBalls += 1;
    }

    // Batter stats (wides do not count as a ball faced; no-balls DO count as ball faced)
    const batter = getBatter(d.batterName);
    if (d.extraType !== 'wide') {
      batter.balls += 1;
    }
    batter.runs += d.runsBatter;
    if (d.runsBatter === 4) batter.fours += 1;
    if (d.runsBatter === 6) batter.sixes += 1;

    // Bowler stats (byes/leg-byes/penalties do NOT count against bowler runs conceded)
    const bowler = getBowler(d.bowlerName);
    if (legal) {
      bowler.legalBalls += 1;
    }
    if (d.extraType === 'wide' || d.extraType === 'no_ball') {
      bowler.runsConceded += d.runsBatter + d.runsExtras;
    } else if (d.extraType === null) {
      bowler.runsConceded += d.runsBatter;
    }

    // Dismissal rules:
    // - On a wide, only stumped/run_out count as wickets
    // - On a no-ball, only run_out counts as a wicket
    const dismissalType = (d.wicketType || 'caught').toLowerCase();
    const validWicket =
      d.isWicket &&
      wickets < 10 &&
      (d.extraType === 'wide'
        ? dismissalType === 'stumped' || dismissalType === 'run_out'
        : d.extraType === 'no_ball'
          ? dismissalType === 'run_out'
          : true);

    if (validWicket) {
      wickets += 1;
      batter.isOut = true;
      batter.dismissal = dismissalType;
      // Run outs are not credited to the bowler
      if (dismissalType !== 'run_out') {
        bowler.wickets += 1;
      }
    }
  }

  // Finalize strike rates & economy rates
  const batters = Array.from(batterMap.values()).map((b) => ({
    ...b,
    strikeRate: b.balls > 0 ? Number(((b.runs / b.balls) * 100).toFixed(1)) : 0,
  }));

  const bowlers = Array.from(bowlerMap.values()).map((bw) => ({
    ...bw,
    overs: formatOvers(bw.legalBalls),
    economy: calculateRunRate(bw.runsConceded, bw.legalBalls),
  }));

  const overs = formatOvers(legalBalls);
  const runRate = calculateRunRate(totalRuns, legalBalls);
  const ballsRemaining = Math.max(0, maxBalls - legalBalls);

  let status: ComputedScoreboard['status'] = 'live';
  let statusLine = `${params.battingTeam} ${totalRuns}/${wickets} (${overs} ov)`;
  let requiredRunRate: number | null = null;
  let runsNeeded: number | null = null;

  if (params.innings === 1) {
    if (legalBalls >= maxBalls || wickets >= 10) {
      status = 'innings_break';
      statusLine = `Innings break · ${params.bowlingTeam} need ${totalRuns + 1} to win`;
    } else {
      statusLine = `1st Innings · ${params.battingTeam} ${totalRuns}/${wickets} (${overs} ov)`;
    }
  } else if (target !== null) {
    runsNeeded = Math.max(0, target - totalRuns);
    requiredRunRate = ballsRemaining > 0 ? calculateRunRate(runsNeeded, ballsRemaining) : 0;

    if (totalRuns >= target) {
      status = 'completed';
      statusLine = `${params.battingTeam} won by ${Math.max(0, 10 - wickets)} wickets`;
    } else if (legalBalls >= maxBalls || wickets >= 10) {
      status = 'completed';
      statusLine =
        runsNeeded === 1
          ? 'Match tied!'
          : `${params.bowlingTeam} won by ${runsNeeded - 1} runs`;
    } else {
      statusLine = `${params.battingTeam} need ${runsNeeded} runs from ${ballsRemaining} balls`;
    }
  }

  return {
    innings: params.innings,
    totalRuns,
    wickets,
    legalBalls,
    overs,
    runRate,
    target,
    requiredRunRate,
    runsNeeded,
    ballsRemaining,
    maxBalls,
    extras,
    batters,
    bowlers,
    lastSequence,
    lastBallLabel,
    status,
    statusLine,
    battingTeam: params.battingTeam,
    bowlingTeam: params.bowlingTeam,
  };
}
