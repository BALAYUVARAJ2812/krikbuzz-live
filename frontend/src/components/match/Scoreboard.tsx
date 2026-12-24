import type { MatchDetail } from '../../types/cricket';
import { TeamCrest } from '../ui/TeamCrest';

interface ScoreboardProps {
  match: MatchDetail;
  scorePulseKey?: number;
}

export function Scoreboard({ match, scorePulseKey = 0 }: ScoreboardProps) {
  const battingTeam =
    match.battingTeamCode === match.homeTeam.code ? match.homeTeam : match.awayTeam;
  const bowlingTeam =
    match.battingTeamCode === match.homeTeam.code ? match.awayTeam : match.homeTeam;

  return (
    <section
      aria-label="Live scoreboard"
      className="relative overflow-hidden rounded-3xl border border-white/[0.1] bg-[#0E1522] shadow-2xl shadow-black/35"
    >
      {/* Top Broadcast Accent Strip */}
      <div
        className="h-1 w-full"
        style={{
          background: `linear-gradient(90deg, ${battingTeam.accentHex}, #C7F464 55%, ${bowlingTeam.accentHex})`,
        }}
      />

      <div className="p-5 sm:p-7">
        {/* Opponent 1st Innings Summary Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-4">
          <div className="flex items-center gap-2.5">
            <TeamCrest
              code={bowlingTeam.code}
              accentHex={bowlingTeam.accentHex}
              secondaryHex={bowlingTeam.secondaryHex}
              size="sm"
            />
            <span className="text-sm font-medium text-[#98A2B3]">{bowlingTeam.name}</span>
            <span className="hidden text-xs text-[#667085] sm:inline">· 1st Innings</span>
          </div>
          <div className="flex items-baseline gap-2 tabular-nums">
            <span className="font-score text-2xl font-bold text-[#CBD5E1]">
              {bowlingTeam.score ?? '—'}
            </span>
            {bowlingTeam.overs ? (
              <span className="text-xs text-[#667085]">({bowlingTeam.overs} ov)</span>
            ) : null}
          </div>
        </div>

        {/* Hero Batting Score */}
        <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-center gap-4">
            <TeamCrest
              code={battingTeam.code}
              accentHex={battingTeam.accentHex}
              secondaryHex={battingTeam.secondaryHex}
              size="lg"
            />
            <div>
              <p className="text-[11px] font-semibold tracking-[0.14em] text-[#C7F464] uppercase">
                {match.inningsNumber === 2 ? '2nd Innings · Chasing' : '1st Innings · Batting'}
              </p>
              <h1 className="mt-0.5 font-display text-2xl font-bold tracking-tight text-[#F5F7FA] sm:text-3xl">
                {battingTeam.name}
              </h1>
              <p className="mt-1 text-sm font-semibold text-[#39D98A]">{match.statusLine}</p>
            </div>
          </div>

          <div className="flex items-baseline gap-3 sm:flex-col sm:items-end sm:gap-0">
            <span
              key={scorePulseKey}
              className="animate-score-pop font-score text-[60px] leading-[0.9] font-extrabold tracking-tight text-[#F5F7FA] sm:text-[76px]"
            >
              {match.currentScore}
            </span>
            <span className="font-score text-2xl font-semibold text-[#C7F464] sm:mt-1">
              {match.overs} <span className="text-base font-medium text-[#98A2B3]">overs</span>
            </span>
          </div>
        </div>

        {/* Key Chase / Rate Metrics Strip */}
        <div className="mt-6 grid grid-cols-2 gap-y-4 border-t border-white/[0.08] pt-5 sm:grid-cols-5 sm:gap-x-4">
          <Metric label="Current RR" value={match.runRate.toFixed(2)} />
          <Metric
            label="Required RR"
            value={match.requiredRunRate ? match.requiredRunRate.toFixed(2) : '—'}
            accent="lime"
          />
          <Metric label="Target" value={match.target ? `${match.target}` : '—'} />
          <Metric
            label="Need"
            value={
              match.runsNeeded !== undefined && match.ballsRemaining !== undefined
                ? `${match.runsNeeded} off ${match.ballsRemaining}`
                : '—'
            }
            accent="green"
          />
          <div className="col-span-2 sm:col-span-1">
            <Metric label="Last 5 Overs" value={match.lastFiveOvers} />
          </div>
        </div>
      </div>
    </section>
  );
}

function Metric({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: 'lime' | 'green';
}) {
  return (
    <div className="sm:border-l sm:border-white/[0.07] sm:pl-4 sm:first:border-l-0 sm:first:pl-0">
      <p className="text-[10px] font-semibold tracking-[0.1em] text-[#667085] uppercase">
        {label}
      </p>
      <p
        className={`mt-1 font-score text-xl leading-none font-bold sm:text-2xl ${
          accent === 'lime'
            ? 'text-[#C7F464]'
            : accent === 'green'
              ? 'text-[#39D98A]'
              : 'text-[#F5F7FA]'
        }`}
      >
        {value}
      </p>
    </div>
  );
}
