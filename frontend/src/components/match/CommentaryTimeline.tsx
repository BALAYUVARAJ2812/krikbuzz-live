import { useMemo, useState } from 'react';
import type { BallOutcomeType, CommentaryItem } from '../../types/cricket';
import { Badge } from '../ui/Badge';

interface CommentaryTimelineProps {
  items: CommentaryItem[];
}

type CommentaryFilter = 'all' | 'boundaries' | 'wickets';

const OUTCOME_BADGE: Record<BallOutcomeType, string> = {
  dot: 'border-white/10 bg-[#151D2B] text-[#98A2B3]',
  single: 'border-white/12 bg-[#1A2436] text-[#F5F7FA]',
  double: 'border-white/15 bg-[#1E2A40] text-[#F5F7FA]',
  triple: 'border-[#39D98A]/30 bg-[#39D98A]/10 text-[#39D98A]',
  four: 'border-[#39D98A]/50 bg-[#39D98A]/18 text-[#39D98A]',
  six: 'border-[#C7F464]/60 bg-[#C7F464] text-[#080B12]',
  wicket: 'border-[#FF5C68]/60 bg-[#FF5C68] text-white',
  extra: 'border-[#F59E0B]/45 bg-[#F59E0B]/15 text-[#FBBF24]',
};

export function CommentaryTimeline({ items }: CommentaryTimelineProps) {
  const [filter, setFilter] = useState<CommentaryFilter>('all');

  const filtered = useMemo(() => {
    if (filter === 'boundaries') return items.filter((i) => i.type === 'four' || i.type === 'six');
    if (filter === 'wickets') return items.filter((i) => i.type === 'wicket');
    return items;
  }, [items, filter]);

  return (
    <div className="space-y-4 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'All Balls' },
              { id: 'boundaries', label: 'Boundaries' },
              { id: 'wickets', label: 'Wickets' },
            ] as Array<{ id: CommentaryFilter; label: string }>
          ).map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setFilter(btn.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                filter === btn.id
                  ? 'border-[#C7F464]/40 bg-[#C7F464]/12 text-[#C7F464]'
                  : 'border-white/10 bg-[#101622] text-[#98A2B3] hover:text-[#F5F7FA]'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <Badge variant="demo">Simulated Feed</Badge>
      </div>

      <div className="divide-y divide-white/[0.07] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101622]">
        {filtered.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-[#98A2B3]">
            No deliveries match this filter yet.
          </p>
        ) : (
          filtered.map((item) => {
            const isMajor = item.type === 'wicket' || item.type === 'six' || item.type === 'four';
            return (
              <article
                key={item.id}
                className={`flex gap-3.5 px-4 py-4 transition-colors sm:gap-4 sm:px-5 ${
                  item.isNew
                    ? 'bg-[#C7F464]/[0.05]'
                    : item.type === 'wicket'
                      ? 'bg-[#FF5C68]/[0.05]'
                      : 'hover:bg-white/[0.02]'
                }`}
              >
                <div className="flex w-12 shrink-0 flex-col items-center gap-1.5 pt-0.5">
                  <span className="font-score text-lg leading-none font-bold text-[#F5F7FA] tabular-nums">
                    {item.overBall}
                  </span>
                  <span
                    className={`inline-flex h-6 min-w-11 items-center justify-center rounded-full border px-1.5 text-[10px] font-bold tracking-wide uppercase ${OUTCOME_BADGE[item.type]}`}
                  >
                    {item.badgeLabel}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-medium text-[#667085]">
                      {item.bowler} to {item.batter}
                    </span>
                    {item.isNew ? <Badge variant="lime">Latest</Badge> : null}
                  </div>
                  <h4
                    className={`mt-1 text-sm font-semibold ${
                      item.type === 'wicket'
                        ? 'text-[#FF7A84]'
                        : item.type === 'six'
                          ? 'text-[#C7F464]'
                          : isMajor
                            ? 'text-[#39D98A]'
                            : 'text-[#F5F7FA]'
                    }`}
                  >
                    {item.title}
                  </h4>
                  <p className="mt-1 text-sm leading-relaxed text-[#98A2B3]">{item.description}</p>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
