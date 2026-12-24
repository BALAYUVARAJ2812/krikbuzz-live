export type MatchFormat = 'T20' | 'ODI' | 'TEST';
export type MatchStatus = 'live' | 'upcoming' | 'innings_break' | 'completed';
export type BallOutcomeType = 'dot' | 'single' | 'double' | 'triple' | 'four' | 'six' | 'wicket' | 'extra';

export interface TeamInfo {
  id: string;
  code: string;
  name: string;
  shortName: string;
  accentHex: string;
  secondaryHex: string;
  score?: string;
  overs?: string;
}

export interface ActiveBatter {
  id: string;
  name: string;
  role: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  onStrike: boolean;
}

export interface ActiveBowler {
  id: string;
  name: string;
  style: string;
  overs: string;
  maidens: number;
  runs: number;
  wickets: number;
  economy: number;
}

export interface RecentBall {
  id: string;
  overBall: string;
  label: string;
  type: BallOutcomeType;
  runs: number;
}

export interface CommentaryItem {
  id: string;
  overBall: string;
  overNumber: number;
  innings: number;
  bowler: string;
  batter: string;
  runs: number;
  type: BallOutcomeType;
  badgeLabel: string;
  title: string;
  description: string;
  isNew?: boolean;
}

export interface BattingRow {
  batter: string;
  dismissal: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isNotOut?: boolean;
  onStrike?: boolean;
}

export interface BowlingRow {
  bowler: string;
  overs: string;
  maidens: number;
  runs: number;
  wickets: number;
  economy: number;
}

export interface InningsScorecard {
  inningsNumber: number;
  teamCode: string;
  teamName: string;
  total: string;
  overs: string;
  runRate: string;
  extras: string;
  batting: BattingRow[];
  bowling: BowlingRow[];
  fallOfWickets: Array<{ wicket: number; score: number; batter: string; over: string }>;
}

export interface RunComparisonPoint {
  over: number;
  homeRuns: number;
  awayRuns: number;
  homeRate: number;
  awayRate: number;
  wicketHome?: boolean;
  wicketAway?: boolean;
}

export interface OverRunsPoint {
  over: string;
  runs: number;
  wicket: boolean;
  phase: 'Powerplay' | 'Middle' | 'Death';
}

export interface MatchPrediction {
  homeWinPct: number;
  awayWinPct: number;
  projectedScore: number;
  parScore: number;
  momentum: 'home' | 'away' | 'balanced';
  momentumNote: string;
  keyFactors: Array<{ label: string; impact: string; favoring: 'home' | 'away' | 'neutral' }>;
  trend: Array<{ over: number; homeWinPct: number }>;
  polls: Array<{
    id: string;
    prompt: string;
    options: Array<{ id: string; label: string; votes: number }>;
    closesIn: string;
  }>;
}

export interface MatchDetail {
  id: string;
  slug: string;
  tournament: string;
  matchNumber: string;
  format: MatchFormat;
  status: MatchStatus;
  statusLine: string;
  venue: string;
  city: string;
  dateTimeLabel: string;
  toss: string;
  homeTeam: TeamInfo;
  awayTeam: TeamInfo;
  battingTeamCode: string;
  inningsNumber: number;
  currentScore: string;
  runs: number;
  wickets: number;
  overs: string;
  runRate: number;
  target?: number;
  requiredRunRate?: number;
  runsNeeded?: number;
  ballsRemaining?: number;
  projectedScore: number;
  partnership: { runs: number; balls: number };
  lastFiveOvers: string;
  isFeatured?: boolean;
  isDemoData: true;
  activeBatters: ActiveBatter[];
  currentBowler: ActiveBowler;
  recentBalls: RecentBall[];
  previousOverBalls: RecentBall[];
  commentary: CommentaryItem[];
  scorecards: InningsScorecard[];
  runWorm: RunComparisonPoint[];
  manhattan: OverRunsPoint[];
  prediction: MatchPrediction;
}

export interface MatchSummary {
  id: string;
  slug: string;
  tournament: string;
  matchNumber: string;
  format: MatchFormat;
  status: MatchStatus;
  statusLine: string;
  venue: string;
  dateTimeLabel: string;
  homeTeam: TeamInfo;
  awayTeam: TeamInfo;
  runRate?: number;
  requiredRunRate?: number;
  isFeatured?: boolean;
  isDemoData: true;
}

export interface LeaderboardEntry {
  rank: number;
  id: string;
  username: string;
  displayName: string;
  avatarInitials: string;
  accentHex: string;
  points: number;
  correctPredictions: number;
  totalPredictions: number;
  accuracyPct: number;
  movement: 'up' | 'down' | 'same';
  movementBy: number;
  streak: number;
  isCurrentUser?: boolean;
}

export interface FanChatMessage {
  id: string;
  matchSlug: string;
  username: string;
  avatarInitials: string;
  accentHex: string;
  body: string;
  timestamp: string;
  tag?: 'MOD' | 'TOP PREDICTOR';
  isSelf?: boolean;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  metricStrip?: Array<{ label: string; value: string }>;
  isDemoReply?: boolean;
}

export interface DemoAuthUser {
  id: string;
  displayName: string;
  email: string;
  favoriteTeam: string;
  isDemoSession: true;
}
