import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MatchDetail } from '../../types/cricket';
import { WinProbabilityBar } from '../predictions/WinProbabilityBar';
import { Badge } from '../ui/Badge';

interface OverviewPanelProps {
  match: MatchDetail;
  onJumpToCommentary: () => void;
}

export function OverviewPanel({ match, onJumpToCommentary }: OverviewPanelProps) {
  const latestInnings = match.scorecards[0];

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Compact Partnership & Key Match Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-white/[0.08] bg-[#101622] p-4">
          <p className="text-[10px] font-semibold tracking-[0.1em] text-[#667085] uppercase">
            Partnership
          </p>
          <p className="mt-1.5 font-score text-3xl leading-none font-bold text-[#F5F7FA]">
            {match.partnership.runs}
            <span className="ml-1 text-base font-normal text-[#98A2B3]">
              ({match.partnership.balls})
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#101622] p-4">
          <p className="text-[10px] font-semibold tracking-[0.1em] text-[#667085] uppercase">
            Projected Score
          </p>
          <p className="mt-1.5 font-score text-3xl leading-none font-bold text-[#C7F464]">
            {match.projectedScore}
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#101622] p-4">
          <p className="text-[10px] font-semibold tracking-[0.1em] text-[#667085] uppercase">
            Target
          </p>
          <p className="mt-1.5 font-score text-3xl leading-none font-bold text-[#F5F7FA]">
            {match.target ?? '—'}
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#101622] p-4">
          <p className="text-[10px] font-semibold tracking-[0.1em] text-[#667085] uppercase">
            Win Edge (Demo)
          </p>
          <p className="mt-1.5 font-score text-3xl leading-none font-bold text-[#39D98A]">
            {match.homeTeam.code} {match.prediction.homeWinPct}%
          </p>
        </div>
      </div>

      {/* Win Probability Strip */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#101622] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-[#F5F7FA]">
            Live Win Probability
          </h3>
          <Badge variant="demo">Demo Model</Badge>
        </div>
        <WinProbabilityBar
          homeLabel={match.homeTeam.name}
          awayLabel={match.awayTeam.name}
          homePct={match.prediction.homeWinPct}
          awayPct={match.prediction.awayWinPct}
          homeColor="#39D98A"
          awayColor="#FACC15"
        />
        <p className="mt-3 text-xs text-[#98A2B3]">{match.prediction.momentumNote}</p>
      </div>

      {/* Run Worm Comparison Chart */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#101622] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#F5F7FA]">
              Chase Comparison (Run Worm)
            </h3>
            <p className="text-xs text-[#667085]">Cumulative runs by over</p>
          </div>
          <div className="flex items-center gap-4 text-xs text-[#98A2B3]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#C7F464]" />
              {match.homeTeam.code}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#60A5FA]" />
              {match.awayTeam.code}
            </span>
          </div>
        </div>

        <div className="mt-4 h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={match.runWorm} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis
                dataKey="over"
                stroke="#667085"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: number) => `${v}ov`}
              />
              <YAxis stroke="#667085" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0B101A',
                  borderColor: 'rgba(255,255,255,0.12)',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: '#F5F7FA',
                }}
              />
              <Line
                type="monotone"
                dataKey="awayRuns"
                name={match.awayTeam.code}
                stroke="#60A5FA"
                strokeWidth={2}
                dot={false}
                strokeDasharray="4 4"
              />
              <Line
                type="monotone"
                dataKey="homeRuns"
                name={match.homeTeam.code}
                stroke="#C7F464"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#C7F464', strokeWidth: 0 }}
                activeDot={{ r: 5, fill: '#C7F464' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Latest Deliveries Preview + Fall of Wickets */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.08] bg-[#101622] p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-[#F5F7FA]">Latest Commentary</h3>
            <button
              type="button"
              onClick={onJumpToCommentary}
              className="text-xs font-semibold text-[#C7F464] hover:underline"
            >
              Full timeline
            </button>
          </div>
          <div className="mt-4 divide-y divide-white/[0.07]">
            {match.commentary.slice(0, 3).map((item) => (
              <div key={item.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-center gap-2">
                  <span className="font-score text-base font-bold text-[#C7F464] tabular-nums">
                    {item.overBall}
                  </span>
                  <span className="text-xs font-semibold text-[#F5F7FA]">{item.title}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#98A2B3] line-clamp-2">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#101622] p-5">
          <h3 className="font-display text-sm font-semibold text-[#F5F7FA]">Fall of Wickets</h3>
          <p className="mt-0.5 text-xs text-[#667085]">{latestInnings?.teamName}</p>
          <div className="mt-4 space-y-2.5">
            {latestInnings?.fallOfWickets.map((fow) => (
              <div
                key={fow.wicket}
                className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#151D2B]/60 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-score text-base font-bold text-[#FF7A84] tabular-nums">
                    {fow.score}/{fow.wicket}
                  </span>
                  <span className="font-medium text-[#F5F7FA]">{fow.batter}</span>
                </div>
                <span className="text-[#98A2B3] tabular-nums">{fow.over} ov</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
