interface WinProbabilityBarProps {
  homeLabel: string;
  awayLabel: string;
  homePct: number;
  awayPct: number;
  homeColor?: string;
  awayColor?: string;
}

export function WinProbabilityBar({
  homeLabel,
  awayLabel,
  homePct,
  awayPct,
  homeColor = '#39D98A',
  awayColor = '#FACC15',
}: WinProbabilityBarProps) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#98A2B3]">{homeLabel}</p>
          <p className="font-score text-3xl leading-none font-extrabold tabular-nums" style={{ color: homeColor }}>
            {homePct}%
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs font-medium text-[#98A2B3]">{awayLabel}</p>
          <p className="font-score text-3xl leading-none font-extrabold tabular-nums" style={{ color: awayColor }}>
            {awayPct}%
          </p>
        </div>
      </div>

      <div className="flex h-3 overflow-hidden rounded-full bg-white/[0.08]">
        <div
          className="h-full transition-all duration-700 ease-out"
          style={{ width: `${homePct}%`, backgroundColor: homeColor }}
        />
        <div
          className="h-full transition-all duration-700 ease-out"
          style={{ width: `${awayPct}%`, backgroundColor: awayColor }}
        />
      </div>
    </div>
  );
}
