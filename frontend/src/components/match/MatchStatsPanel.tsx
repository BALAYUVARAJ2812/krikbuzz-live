import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MatchDetail } from '../../types/cricket';

interface MatchStatsPanelProps {
  match: MatchDetail;
}

export function MatchStatsPanel({ match }: MatchStatsPanelProps) {
  const powerplay = match.manhattan.filter((o) => o.phase === 'Powerplay');
  const middle = match.manhattan.filter((o) => o.phase === 'Middle');
  const death = match.manhattan.filter((o) => o.phase === 'Death');

  const sumPhase = (arr: typeof powerplay) => ({
    runs: arr.reduce((s, o) => s + o.runs, 0),
    wickets: arr.filter((o) => o.wicket).length,
    overs: arr.length,
  });

  const phases = [
    { label: 'Powerplay (1–6)', ...sumPhase(powerplay), accent: '#60A5FA' },
    { label: 'Middle (7–15)', ...sumPhase(middle), accent: '#39D98A' },
    { label: 'Death (16–20)', ...sumPhase(death), accent: '#C7F464' },
  ];

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Manhattan Chart */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#101622] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#F5F7FA]">
              Runs Per Over (Manhattan)
            </h3>
            <p className="text-xs text-[#667085]">Red bars indicate overs where a wicket fell</p>
          </div>
          <div className="flex items-center gap-4 text-xs text-[#98A2B3]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#39D98A]" /> Clean Over
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#FF5C68]" /> Wicket Over
            </span>
          </div>
        </div>

        <div className="mt-4 h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={match.manhattan} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis
                dataKey="over"
                stroke="#667085"
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <YAxis stroke="#667085" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip
                cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                contentStyle={{
                  backgroundColor: '#0B101A',
                  borderColor: 'rgba(255,255,255,0.12)',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: '#F5F7FA',
                }}
              />
              <Bar dataKey="runs" name="Runs" radius={[6, 6, 0, 0]}>
                {match.manhattan.map((entry) => (
                  <Cell
                    key={entry.over}
                    fill={entry.wicket ? '#FF5C68' : entry.phase === 'Death' ? '#C7F464' : '#39D98A'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Phase Breakdown */}
      <div className="grid gap-3 sm:grid-cols-3">
        {phases.map((phase) => {
          const rpo = phase.overs > 0 ? (phase.runs / phase.overs).toFixed(2) : '0.00';
          return (
            <div
              key={phase.label}
              className="rounded-2xl border border-white/[0.08] bg-[#101622] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#98A2B3]">{phase.label}</p>
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: phase.accent }}
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 font-score text-3xl leading-none font-bold text-[#F5F7FA] tabular-nums">
                {phase.runs}/{phase.wickets}
              </p>
              <p className="mt-1.5 text-xs text-[#667085] tabular-nums">
                {phase.overs} overs · RPO {rpo}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
