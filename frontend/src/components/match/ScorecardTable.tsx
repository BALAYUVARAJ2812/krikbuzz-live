import { useState } from 'react';
import type { InningsScorecard } from '../../types/cricket';

interface ScorecardTableProps {
  scorecards: InningsScorecard[];
}

export function ScorecardTable({ scorecards }: ScorecardTableProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const innings = scorecards[activeIndex] ?? scorecards[0];

  if (!innings) return null;

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Innings Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {scorecards.map((card, idx) => (
          <button
            key={card.inningsNumber}
            type="button"
            onClick={() => setActiveIndex(idx)}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors ${
              idx === activeIndex
                ? 'border-[#C7F464]/45 bg-[#C7F464]/12 text-[#C7F464]'
                : 'border-white/10 bg-[#101622] text-[#98A2B3] hover:text-[#F5F7FA]'
            }`}
          >
            <span>{card.teamName}</span>
            <span className="font-score text-base font-bold text-[#F5F7FA] tabular-nums">
              {card.total}
            </span>
          </button>
        ))}
      </div>

      {/* Batting Table */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101622]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3.5 sm:px-5">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#F5F7FA]">
              {innings.teamName} · Batting
            </h3>
            <p className="text-xs text-[#667085]">
              {innings.overs} overs · Run Rate {innings.runRate}
            </p>
          </div>
          <span className="font-score text-2xl font-bold text-[#C7F464] tabular-nums">
            {innings.total}
          </span>
        </div>

        <div className="overflow-x-auto kb-scroll">
          <table className="w-full min-w-[540px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.06] text-[10px] font-semibold tracking-[0.1em] text-[#667085] uppercase">
                <th className="px-4 py-2.5 sm:px-5">Batter</th>
                <th className="px-3 py-2.5 text-right">R</th>
                <th className="px-3 py-2.5 text-right">B</th>
                <th className="px-3 py-2.5 text-right">4s</th>
                <th className="px-3 py-2.5 text-right">6s</th>
                <th className="px-4 py-2.5 text-right sm:px-5">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] tabular-nums">
              {innings.batting.map((row) => (
                <tr key={row.batter} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 sm:px-5">
                    <p className="font-semibold text-[#F5F7FA]">
                      {row.batter}
                      {row.onStrike ? <span className="ml-0.5 text-[#C7F464]">*</span> : null}
                    </p>
                    <p
                      className={`text-xs ${
                        row.isNotOut ? 'text-[#39D98A]' : 'text-[#667085]'
                      }`}
                    >
                      {row.dismissal}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-right font-score text-lg font-bold text-[#F5F7FA]">
                    {row.runs}
                  </td>
                  <td className="px-3 py-3 text-right text-xs text-[#98A2B3]">{row.balls}</td>
                  <td className="px-3 py-3 text-right text-xs text-[#98A2B3]">{row.fours}</td>
                  <td className="px-3 py-3 text-right text-xs text-[#98A2B3]">{row.sixes}</td>
                  <td className="px-4 py-3 text-right text-xs font-medium text-[#CBD5E1] sm:px-5">
                    {row.strikeRate.toFixed(1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] bg-[#0B101A]/70 px-4 py-3 text-xs text-[#98A2B3] sm:px-5">
          <span>Extras: {innings.extras}</span>
          <span>
            Total: <strong className="text-[#F5F7FA]">{innings.total}</strong> ({innings.overs} ov)
          </span>
        </div>
      </div>

      {/* Bowling Table */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101622]">
        <div className="border-b border-white/[0.08] px-4 py-3.5 sm:px-5">
          <h3 className="font-display text-sm font-semibold text-[#F5F7FA]">Bowling Figures</h3>
        </div>

        <div className="overflow-x-auto kb-scroll">
          <table className="w-full min-w-[500px] text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.06] text-[10px] font-semibold tracking-[0.1em] text-[#667085] uppercase">
                <th className="px-4 py-2.5 sm:px-5">Bowler</th>
                <th className="px-3 py-2.5 text-right">O</th>
                <th className="px-3 py-2.5 text-right">M</th>
                <th className="px-3 py-2.5 text-right">R</th>
                <th className="px-3 py-2.5 text-right">W</th>
                <th className="px-4 py-2.5 text-right sm:px-5">Econ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] tabular-nums">
              {innings.bowling.map((row) => (
                <tr key={row.bowler} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-semibold text-[#F5F7FA] sm:px-5">{row.bowler}</td>
                  <td className="px-3 py-3 text-right text-xs text-[#98A2B3]">{row.overs}</td>
                  <td className="px-3 py-3 text-right text-xs text-[#98A2B3]">{row.maidens}</td>
                  <td className="px-3 py-3 text-right text-xs text-[#CBD5E1]">{row.runs}</td>
                  <td className="px-3 py-3 text-right font-score text-lg font-bold text-[#C7F464]">
                    {row.wickets}
                  </td>
                  <td className="px-4 py-3 text-right text-xs font-medium text-[#CBD5E1] sm:px-5">
                    {row.economy.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
