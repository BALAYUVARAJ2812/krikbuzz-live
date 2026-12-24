import type { ActiveBatter, ActiveBowler } from '../../types/cricket';

interface CurrentPlayersBarProps {
  batters: ActiveBatter[];
  bowler: ActiveBowler;
}

export function CurrentPlayersBar({ batters, bowler }: CurrentPlayersBarProps) {
  return (
    <section
      aria-label="Current batters and bowler"
      className="grid gap-3 md:grid-cols-[1.35fr_0.65fr]"
    >
      {/* Batters */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101622]">
        <div className="grid grid-cols-[1.5fr_repeat(4,minmax(0,0.6fr))] items-center border-b border-white/[0.06] px-4 py-2 text-[10px] font-semibold tracking-[0.1em] text-[#667085] uppercase">
          <span>At the crease</span>
          <span className="text-right">R(B)</span>
          <span className="text-right">4s</span>
          <span className="text-right">6s</span>
          <span className="text-right">SR</span>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {batters.map((batter) => (
            <div
              key={batter.id}
              className="grid grid-cols-[1.5fr_repeat(4,minmax(0,0.6fr))] items-center px-4 py-3 text-sm tabular-nums"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    batter.onStrike ? 'bg-[#C7F464]' : 'bg-transparent ring-1 ring-white/20'
                  }`}
                  aria-label={batter.onStrike ? 'On strike' : 'Non-striker'}
                />
                <span className="truncate font-semibold text-[#F5F7FA]">
                  {batter.name}
                  {batter.onStrike ? <span className="ml-0.5 text-[#C7F464]">*</span> : null}
                </span>
                <span className="hidden text-[10px] text-[#667085] sm:inline">{batter.role}</span>
              </div>
              <span className="text-right font-semibold text-[#F5F7FA]">
                {batter.runs}
                <span className="ml-0.5 text-xs font-normal text-[#98A2B3]">({batter.balls})</span>
              </span>
              <span className="text-right text-xs text-[#98A2B3]">{batter.fours}</span>
              <span className="text-right text-xs text-[#98A2B3]">{batter.sixes}</span>
              <span className="text-right text-xs font-medium text-[#39D98A]">
                {batter.strikeRate.toFixed(1)}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Current Bowler */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101622]">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-2 text-[10px] font-semibold tracking-[0.1em] text-[#667085] uppercase">
          <span>Bowling</span>
          <span>O · R · W · ECON</span>
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-4">
          <div className="min-w-0">
            <p className="truncate font-semibold text-[#F5F7FA]">{bowler.name}</p>
            <p className="mt-0.5 text-xs text-[#667085]">{bowler.style} · Active spell</p>
          </div>
          <div className="flex items-baseline gap-2.5 text-right tabular-nums">
            <div>
              <p className="font-score text-2xl leading-none font-bold text-[#F5F7FA]">
                {bowler.wickets}/{bowler.runs}
              </p>
              <p className="mt-0.5 text-[11px] text-[#98A2B3]">
                {bowler.overs} ov · Econ {bowler.economy.toFixed(2)}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
