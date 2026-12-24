import { Radio } from 'lucide-react';
import { useMemo, useState } from 'react';
import { MatchCard } from '../components/home/MatchCard';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { DEMO_MATCH_SUMMARIES } from '../data/mockMatches';
import type { MatchFormat, MatchStatus } from '../types/cricket';

type StatusFilter = 'all' | 'live' | MatchStatus;
type FormatFilter = 'all' | MatchFormat;

export function MatchesPage() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('all');

  const filtered = useMemo(() => {
    return DEMO_MATCH_SUMMARIES.filter((match) => {
      const statusOk =
        statusFilter === 'all' ||
        (statusFilter === 'live'
          ? match.status === 'live' || match.status === 'innings_break'
          : match.status === statusFilter);
      const formatOk = formatFilter === 'all' || match.format === formatFilter;
      return statusOk && formatOk;
    });
  }, [statusFilter, formatFilter]);

  return (
    <div className="space-y-8 animate-fade-up">
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="live" pulseDot>Live Centre</Badge>
            <Badge variant="demo">Demo Fixtures</Badge>
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#F5F7FA]">
            Matches & Schedule
          </h1>
          <p className="mt-1.5 text-sm text-[#98A2B3]">
            Select any match to open its scoreboard, commentary timeline, scorecard, and predictions.
          </p>
        </div>

        {/* Format Switch */}
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'T20', 'ODI', 'TEST'] as FormatFilter[]).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => setFormatFilter(fmt)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                formatFilter === fmt
                  ? 'border-[#C7F464]/40 bg-[#C7F464]/12 text-[#C7F464]'
                  : 'border-white/10 bg-[#101622] text-[#98A2B3] hover:text-[#F5F7FA]'
              }`}
            >
              {fmt === 'all' ? 'All Formats' : fmt}
            </button>
          ))}
        </div>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1 kb-scroll">
        {(
          [
            { id: 'all', label: 'All Matches' },
            { id: 'live', label: 'Live & Break' },
            { id: 'upcoming', label: 'Upcoming' },
            { id: 'completed', label: 'Completed' },
          ] as Array<{ id: StatusFilter; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              statusFilter === tab.id
                ? 'bg-[#F5F7FA] text-[#080B12]'
                : 'bg-[#101622] text-[#98A2B3] hover:bg-[#151D2B] hover:text-[#F5F7FA]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Radio className="h-5 w-5" />}
          title="No matches match these filters"
          description="Try resetting the status or format filter to view all demo fixtures."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((match) => (
            <MatchCard key={match.id} match={match} />
          ))}
        </div>
      )}
    </div>
  );
}
