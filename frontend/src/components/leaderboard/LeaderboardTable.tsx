import { ArrowDown, ArrowUp, Minus } from 'lucide-react';
import type { LeaderboardEntry } from '../../types/cricket';
import { Badge } from '../ui/Badge';

interface LeaderboardTableProps {
  entries: LeaderboardEntry[];
}

export function LeaderboardTable({ entries }: LeaderboardTableProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101622]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3.5 sm:px-5">
        <h2 className="font-display text-sm font-semibold text-[#F5F7FA]">Global Rankings</h2>
        <Badge variant="demo">Demo Standings</Badge>
      </div>

      <div className="overflow-x-auto kb-scroll">
        <table className="w-full min-w-[580px] text-left text-sm">
          <thead>
            <tr className="border-b border-white/[0.06] text-[10px] font-semibold tracking-[0.1em] text-[#667085] uppercase">
              <th className="px-4 py-3 sm:px-5">Rank</th>
              <th className="px-3 py-3">Predictor</th>
              <th className="px-3 py-3 text-right">Points</th>
              <th className="px-3 py-3 text-right">Correct</th>
              <th className="px-3 py-3 text-right">Accuracy</th>
              <th className="px-4 py-3 text-right sm:px-5">Trend</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06] tabular-nums">
            {entries.map((entry) => (
              <tr
                key={entry.id}
                className={`transition-colors ${
                  entry.isCurrentUser
                    ? 'bg-[#C7F464]/[0.07] hover:bg-[#C7F464]/[0.1]'
                    : 'hover:bg-white/[0.02]'
                }`}
              >
                <td className="px-4 py-3.5 sm:px-5">
                  <span
                    className={`font-score text-xl font-bold ${
                      entry.rank === 1
                        ? 'text-[#C7F464]'
                        : entry.rank <= 3
                          ? 'text-[#F5F7FA]'
                          : 'text-[#98A2B3]'
                    }`}
                  >
                    #{entry.rank}
                  </span>
                </td>
                <td className="px-3 py-3.5">
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border bg-[#0B101A] text-xs font-bold text-[#F5F7FA]"
                      style={{ borderColor: `${entry.accentHex}70` }}
                    >
                      {entry.avatarInitials}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-semibold text-[#F5F7FA]">
                          {entry.displayName}
                        </span>
                        {entry.isCurrentUser ? <Badge variant="lime">You</Badge> : null}
                      </div>
                      <p className="text-xs text-[#667085]">@{entry.username}</p>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-3.5 text-right font-score text-xl font-bold text-[#F5F7FA]">
                  {entry.points.toLocaleString()}
                </td>
                <td className="px-3 py-3.5 text-right text-xs text-[#98A2B3]">
                  {entry.correctPredictions}/{entry.totalPredictions}
                </td>
                <td className="px-3 py-3.5 text-right text-xs font-semibold text-[#39D98A]">
                  {entry.accuracyPct.toFixed(1)}%
                </td>
                <td className="px-4 py-3.5 text-right sm:px-5">
                  {entry.movement === 'up' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#39D98A]">
                      <ArrowUp className="h-3.5 w-3.5" /> {entry.movementBy}
                    </span>
                  ) : entry.movement === 'down' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF7A84]">
                      <ArrowDown className="h-3.5 w-3.5" /> {entry.movementBy}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs text-[#667085]">
                      <Minus className="h-3.5 w-3.5" />
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
