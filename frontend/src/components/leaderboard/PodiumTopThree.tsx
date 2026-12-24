import { Crown, Flame } from 'lucide-react';
import type { LeaderboardEntry } from '../../types/cricket';

interface PodiumTopThreeProps {
  entries: LeaderboardEntry[];
}

export function PodiumTopThree({ entries }: PodiumTopThreeProps) {
  const first = entries[0];
  const second = entries[1];
  const third = entries[2];
  if (!first || !second || !third) return null;

  const ordered = [
    { entry: second, height: 'sm:pt-8', medal: '#CBD5E1', label: '2nd' },
    { entry: first, height: 'sm:pt-0', medal: '#C7F464', label: '1st', champion: true },
    { entry: third, height: 'sm:pt-12', medal: '#F59E0B', label: '3rd' },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
      {ordered.map(({ entry, height, medal, label, champion }) => (
        <div key={entry.id} className={height}>
          <div
            className={`relative rounded-2xl border p-5 text-center transition-transform hover:-translate-y-0.5 ${
              champion
                ? 'border-[#C7F464]/45 bg-gradient-to-b from-[#C7F464]/[0.11] to-[#101622]'
                : 'border-white/[0.08] bg-[#101622]'
            }`}
          >
            {champion ? (
              <div className="mx-auto mb-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#C7F464] text-[#080B12]">
                <Crown className="h-4 w-4" />
              </div>
            ) : (
              <span
                className="mb-2 inline-block font-score text-sm font-bold tracking-wider uppercase"
                style={{ color: medal }}
              >
                {label} Place
              </span>
            )}

            <div
              className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border-2 bg-[#0B101A] font-display text-lg font-bold text-[#F5F7FA]"
              style={{ borderColor: entry.accentHex }}
            >
              {entry.avatarInitials}
            </div>

            <h3 className="mt-3 font-display text-base font-bold text-[#F5F7FA]">
              {entry.displayName}
            </h3>
            <p className="text-xs text-[#667085]">@{entry.username}</p>

            <p className="mt-3 font-score text-4xl leading-none font-extrabold text-[#F5F7FA] tabular-nums">
              {entry.points.toLocaleString()}
              <span className="ml-1 text-xs font-medium tracking-wider text-[#98A2B3] uppercase">
                pts
              </span>
            </p>

            <div className="mt-3 flex items-center justify-center gap-3 border-t border-white/[0.07] pt-3 text-xs text-[#98A2B3] tabular-nums">
              <span>{entry.accuracyPct.toFixed(1)}% acc</span>
              <span className="inline-flex items-center gap-1 text-[#FBBF24]">
                <Flame className="h-3 w-3" /> {entry.streak}
              </span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
