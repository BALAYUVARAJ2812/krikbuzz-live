import type { BallOutcomeType, RecentBall } from '../../types/cricket';

interface RecentOversStripProps {
  currentOverBalls: RecentBall[];
  previousOverBalls: RecentBall[];
  currentOverNumber: string;
}

const BALL_STYLES: Record<BallOutcomeType, string> = {
  dot: 'border-white/10 bg-[#151D2B] text-[#98A2B3]',
  single: 'border-white/12 bg-[#1A2436] text-[#F5F7FA]',
  double: 'border-white/15 bg-[#1E2A40] text-[#F5F7FA]',
  triple: 'border-[#39D98A]/30 bg-[#39D98A]/10 text-[#39D98A]',
  four: 'border-[#39D98A]/50 bg-[#39D98A]/18 text-[#39D98A]',
  six: 'border-[#C7F464]/60 bg-[#C7F464] text-[#080B12]',
  wicket: 'border-[#FF5C68]/60 bg-[#FF5C68] text-white',
  extra: 'border-[#F59E0B]/45 bg-[#F59E0B]/15 text-[#FBBF24]',
};

function BallPill({ ball }: { ball: RecentBall }) {
  return (
    <span
      title={`${ball.overBall}: ${ball.label}`}
      className={`inline-flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full border px-1.5 font-score text-sm font-bold tabular-nums transition-transform hover:scale-105 ${BALL_STYLES[ball.type]}`}
    >
      {ball.label}
    </span>
  );
}

export function RecentOversStrip({
  currentOverBalls,
  previousOverBalls,
  currentOverNumber,
}: RecentOversStripProps) {
  const prevRuns = previousOverBalls.reduce((sum, ball) => sum + ball.runs, 0);
  const currRuns = currentOverBalls.reduce((sum, ball) => sum + ball.runs, 0);

  return (
    <section
      aria-label="Recent deliveries"
      className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#101622] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-center gap-3 overflow-x-auto pb-1 sm:pb-0 kb-scroll">
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-[10px] font-semibold tracking-[0.1em] text-[#667085] uppercase">
            Prev ({prevRuns})
          </span>
          <div className="flex items-center gap-1.5">
            {previousOverBalls.map((ball) => (
              <BallPill key={ball.id} ball={ball} />
            ))}
          </div>
        </div>

        <span className="h-6 w-px shrink-0 bg-white/10" aria-hidden="true" />

        <div className="flex shrink-0 items-center gap-2">
          <span className="text-[10px] font-semibold tracking-[0.1em] text-[#C7F464] uppercase">
            Ov {currentOverNumber} ({currRuns})
          </span>
          <div className="flex items-center gap-1.5">
            {currentOverBalls.map((ball) => (
              <BallPill key={ball.id} ball={ball} />
            ))}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="hidden shrink-0 items-center gap-3 text-[10px] text-[#667085] xl:flex">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#39D98A]" /> Four
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#C7F464]" /> Six
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#FF5C68]" /> Wicket
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#F59E0B]" /> Extra
        </span>
      </div>
    </section>
  );
}
