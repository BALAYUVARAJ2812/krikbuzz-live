import type {
  ActiveBatter,
  ActiveBowler,
  BallOutcomeType,
  CommentaryItem,
  MatchDetail,
  RecentBall,
} from '../types/cricket';

export interface BackendBall {
  id: string;
  sequence_number: number;
  innings: number;
  over_number: number;
  ball_number: number;
  batter_name: string;
  bowler_name: string;
  runs_batter: number;
  runs_extras: number;
  extra_type: 'wide' | 'no_ball' | 'bye' | 'leg_bye' | 'penalty' | null;
  is_legal: boolean;
  is_wicket: boolean;
  wicket_type: string | null;
  commentary: string | null;
}

export interface BackendScoreboard {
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
  extras: {
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
    penalties: number;
    total: number;
  };
  batters: Array<{
    name: string;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    strikeRate: number;
    isOut: boolean;
    dismissal: string | null;
  }>;
  bowlers: Array<{
    name: string;
    legalBalls: number;
    overs: string;
    runsConceded: number;
    wickets: number;
    economy: number;
  }>;
  lastSequence: number;
  lastBallLabel: string;
  status: 'live' | 'innings_break' | 'completed';
  statusLine: string;
  battingTeam: string;
  bowlingTeam: string;
}

function mapBallType(ball: BackendBall): BallOutcomeType {
  if (ball.is_wicket) return 'wicket';
  if (ball.extra_type) return 'extra';
  if (ball.runs_batter === 6) return 'six';
  if (ball.runs_batter === 4) return 'four';
  if (ball.runs_batter === 3) return 'triple';
  if (ball.runs_batter === 2) return 'double';
  if (ball.runs_batter === 1) return 'single';
  return 'dot';
}

function mapBallLabel(ball: BackendBall): string {
  if (ball.is_wicket) return 'W';
  if (ball.extra_type === 'wide') return ball.runs_extras > 1 ? `${ball.runs_extras}WD` : 'WD';
  if (ball.extra_type === 'no_ball') {
    const total = ball.runs_batter + ball.runs_extras;
    return total > 1 ? `${total}NB` : 'NB';
  }
  if (ball.extra_type === 'bye') return `${ball.runs_extras}B`;
  if (ball.extra_type === 'leg_bye') return `${ball.runs_extras}LB`;
  return String(ball.runs_batter);
}

function toRecentBall(ball: BackendBall): RecentBall {
  return {
    id: ball.id,
    overBall: `${ball.over_number}.${ball.ball_number}`,
    label: mapBallLabel(ball),
    type: mapBallType(ball),
    runs: ball.runs_batter + ball.runs_extras,
  };
}

export function mapBackendBallToCommentary(ball: BackendBall, isNew = false): CommentaryItem {
  return {
    id: ball.id,
    overBall: `${ball.over_number}.${ball.ball_number}`,
    overNumber: ball.over_number,
    innings: ball.innings,
    bowler: ball.bowler_name,
    batter: ball.batter_name,
    runs: ball.runs_batter + ball.runs_extras,
    type: mapBallType(ball),
    badgeLabel: mapBallLabel(ball),
    title: `${ball.bowler_name} to ${ball.batter_name}`,
    description: ball.commentary || `${ball.batter_name} scores ${ball.runs_batter + ball.runs_extras}`,
    isNew,
  };
}

export function applyLiveSnapshotToMatch(
  base: MatchDetail,
  scoreboard: BackendScoreboard,
  balls: BackendBall[],
): MatchDetail {
  const inningsBalls = balls
    .filter((b) => b.innings === scoreboard.innings)
    .sort((a, b) => a.sequence_number - b.sequence_number);

  const currentOverIdx = Math.floor(scoreboard.legalBalls / 6);
  const currentOverBalls = inningsBalls
    .filter((b) => b.over_number === currentOverIdx)
    .map(toRecentBall);
  const previousOverBalls =
    currentOverIdx > 0
      ? inningsBalls.filter((b) => b.over_number === currentOverIdx - 1).map(toRecentBall)
      : [];

  const notOutBatters = scoreboard.batters.filter((b) => !b.isOut);
  const latestBall = inningsBalls[inningsBalls.length - 1];
  const strikerName = latestBall?.batter_name;

  const activeBatters: ActiveBatter[] = (notOutBatters.length > 0
    ? notOutBatters.slice(-2)
    : scoreboard.batters.slice(-2)
  ).map((b, idx) => ({
    id: `live-b-${idx}-${b.name}`,
    name: b.name,
    role: 'BAT',
    runs: b.runs,
    balls: b.balls,
    fours: b.fours,
    sixes: b.sixes,
    strikeRate: b.strikeRate,
    onStrike: strikerName ? b.name === strikerName : idx === 0,
  }));

  const currentBowlerName = latestBall?.bowler_name;
  const matchedBowler =
    scoreboard.bowlers.find((bw) => bw.name === currentBowlerName) ??
    scoreboard.bowlers[scoreboard.bowlers.length - 1];

  const currentBowler: ActiveBowler = matchedBowler
    ? {
        id: `live-bw-${matchedBowler.name}`,
        name: matchedBowler.name,
        style: 'LIVE',
        overs: matchedBowler.overs,
        maidens: 0,
        runs: matchedBowler.runsConceded,
        wickets: matchedBowler.wickets,
        economy: matchedBowler.economy,
      }
    : base.currentBowler;

  const currentScore = `${scoreboard.totalRuns}/${scoreboard.wickets}`;
  const isHomeBatting = scoreboard.battingTeam === base.homeTeam.code;

  const updatedScorecards = [
    {
      inningsNumber: scoreboard.innings,
      teamCode: scoreboard.battingTeam,
      teamName: `${scoreboard.battingTeam} Innings`,
      total: currentScore,
      overs: scoreboard.overs,
      runRate: scoreboard.runRate.toFixed(2),
      extras: `${scoreboard.extras.total} (b ${scoreboard.extras.byes}, lb ${scoreboard.extras.legByes}, w ${scoreboard.extras.wides}, nb ${scoreboard.extras.noBalls})`,
      batting: scoreboard.batters.map((b) => ({
        batter: b.name,
        dismissal: b.isOut ? b.dismissal || 'out' : 'not out',
        runs: b.runs,
        balls: b.balls,
        fours: b.fours,
        sixes: b.sixes,
        strikeRate: b.strikeRate,
        isNotOut: !b.isOut,
        onStrike: !b.isOut && b.name === strikerName,
      })),
      bowling: scoreboard.bowlers.map((bw) => ({
        bowler: bw.name,
        overs: bw.overs,
        maidens: 0,
        runs: bw.runsConceded,
        wickets: bw.wickets,
        economy: bw.economy,
      })),
      fallOfWickets: base.scorecards[0]?.fallOfWickets ?? [],
    },
    ...base.scorecards.filter((sc) => sc.inningsNumber !== scoreboard.innings),
  ];

  return {
    ...base,
    status: scoreboard.status,
    statusLine: scoreboard.statusLine,
    battingTeamCode: scoreboard.battingTeam,
    inningsNumber: scoreboard.innings,
    currentScore,
    runs: scoreboard.totalRuns,
    wickets: scoreboard.wickets,
    overs: scoreboard.overs,
    runRate: scoreboard.runRate,
    target: scoreboard.target ?? undefined,
    requiredRunRate: scoreboard.requiredRunRate ?? undefined,
    runsNeeded: scoreboard.runsNeeded ?? undefined,
    ballsRemaining: scoreboard.ballsRemaining,
    homeTeam: isHomeBatting
      ? { ...base.homeTeam, score: currentScore, overs: scoreboard.overs }
      : base.homeTeam,
    awayTeam: !isHomeBatting
      ? { ...base.awayTeam, score: currentScore, overs: scoreboard.overs }
      : base.awayTeam,
    activeBatters: activeBatters.length > 0 ? activeBatters : base.activeBatters,
    currentBowler,
    recentBalls: currentOverBalls,
    previousOverBalls,
    commentary:
      inningsBalls.length > 0
        ? [...inningsBalls]
            .reverse()
            .slice(0, 40)
            .map((b, i) => mapBackendBallToCommentary(b, i === 0))
        : base.commentary,
    scorecards: updatedScorecards,
  };
}
