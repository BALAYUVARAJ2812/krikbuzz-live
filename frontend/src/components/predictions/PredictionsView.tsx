import { ArrowDownRight, ArrowUpRight, Minus, Sparkles } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MatchDetail } from '../../types/cricket';
import { Badge } from '../ui/Badge';
import { OverPredictionsPanel } from './OverPredictionsPanel';
import { PredictionPollCard } from './PredictionPollCard';
import { WinProbabilityBar } from './WinProbabilityBar';

interface PredictionsViewProps {
  match: MatchDetail;
}

export function PredictionsView({ match }: PredictionsViewProps) {
  const { prediction } = match;

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Live Persisted Over-by-Over Predictions (Phase 5) */}
      <OverPredictionsPanel matchSlug="demo" />

      {/* Main Probability Panel */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#101622] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#C7F464]" />
              <h3 className="font-display text-base font-semibold text-[#F5F7FA]">
                Win Probability & Momentum
              </h3>
            </div>
            <p className="mt-1 text-xs text-[#98A2B3]">
              Illustrative demo predictions — clearly separated from actual live scoreboard data.
            </p>
          </div>
          <Badge variant="demo">Demo Model</Badge>
        </div>

        <div className="mt-5">
          <WinProbabilityBar
            homeLabel={match.homeTeam.name}
            awayLabel={match.awayTeam.name}
            homePct={prediction.homeWinPct}
            awayPct={prediction.awayWinPct}
          />
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/[0.07] bg-[#151D2B]/60 p-3.5">
            <p className="text-[10px] font-semibold tracking-[0.1em] text-[#667085] uppercase">
              Projected Total
            </p>
            <p className="mt-1 font-score text-3xl leading-none font-bold text-[#C7F464]">
              {prediction.projectedScore}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-[#151D2B]/60 p-3.5">
            <p className="text-[10px] font-semibold tracking-[0.1em] text-[#667085] uppercase">
              Par Target
            </p>
            <p className="mt-1 font-score text-3xl leading-none font-bold text-[#F5F7FA]">
              {prediction.parScore}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-[#151D2B]/60 p-3.5">
            <p className="text-[10px] font-semibold tracking-[0.1em] text-[#667085] uppercase">
              Momentum Shift
            </p>
            <p className="mt-1 font-score text-3xl leading-none font-bold text-[#39D98A]">
              +14% {match.homeTeam.code}
            </p>
          </div>
        </div>

        {/* Win Probability Trend Chart */}
        <div className="mt-6 h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={prediction.trend} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="winProbFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#39D98A" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#39D98A" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis
                dataKey="over"
                stroke="#667085"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: number) => `${v}ov`}
              />
              <YAxis
                domain={[0, 100]}
                stroke="#667085"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: number) => `${v}%`}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0B101A',
                  borderColor: 'rgba(255,255,255,0.12)',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: '#F5F7FA',
                }}
                formatter={(value) => [`${value}%`, `${match.homeTeam.code} Win Prob`]}
              />
              <Area
                type="monotone"
                dataKey="homeWinPct"
                stroke="#39D98A"
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#winProbFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Interactive Fan Polls */}
      <div className="grid gap-4 md:grid-cols-2">
        {prediction.polls.map((poll) => (
          <PredictionPollCard
            key={poll.id}
            prompt={poll.prompt}
            closesIn={poll.closesIn}
            options={poll.options}
          />
        ))}
      </div>

      {/* Key Match Factors */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#101622] p-5">
        <h3 className="font-display text-sm font-semibold text-[#F5F7FA]">
          Key Factors Driving the Model
        </h3>
        <div className="mt-4 divide-y divide-white/[0.07]">
          {prediction.keyFactors.map((factor) => (
            <div key={factor.label} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div>
                <p className="text-sm font-medium text-[#F5F7FA]">{factor.label}</p>
                <p className="mt-0.5 text-xs text-[#98A2B3]">{factor.impact}</p>
              </div>
              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                  factor.favoring === 'home'
                    ? 'border-[#39D98A]/35 bg-[#39D98A]/10 text-[#39D98A]'
                    : factor.favoring === 'away'
                      ? 'border-[#FACC15]/35 bg-[#FACC15]/10 text-[#FACC15]'
                      : 'border-white/10 bg-white/[0.04] text-[#98A2B3]'
                }`}
              >
                {factor.favoring === 'home' ? (
                  <>
                    <ArrowUpRight className="h-3 w-3" /> {match.homeTeam.code}
                  </>
                ) : factor.favoring === 'away' ? (
                  <>
                    <ArrowDownRight className="h-3 w-3" /> {match.awayTeam.code}
                  </>
                ) : (
                  <>
                    <Minus className="h-3 w-3" /> Neutral
                  </>
                )}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
