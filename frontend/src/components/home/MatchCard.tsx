import { ArrowUpRight, CalendarClock, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { MatchSummary } from '../../types/cricket';
import { Badge } from '../ui/Badge';
import { TeamCrest } from '../ui/TeamCrest';

interface MatchCardProps {
  match: MatchSummary;
}

export function MatchCard({ match }: MatchCardProps) {
  const isLive = match.status === 'live';
  const isBreak = match.status === 'innings_break';
  const isUpcoming = match.status === 'upcoming';
  const isCompleted = match.status === 'completed';

  return (
    <Link
      to={`/matches/${match.slug}`}
      className={`group flex h-full flex-col rounded-2xl border p-4 transition-all duration-200 hover:-translate-y-0.5 sm:p-5 ${
        isLive
          ? 'border-[#FF5C68]/25 bg-[#101622] hover:border-[#C7F464]/45'
          : isBreak
            ? 'border-[#F59E0B]/20 bg-[#101622] hover:border-[#F59E0B]/40'
            : isUpcoming
              ? 'border-white/[0.08] bg-[#0D131E] hover:border-white/20'
              : 'border-white/[0.07] bg-[#0C111B] hover:border-white/18'
      }`}
    >
      {/* Top Meta */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold tracking-[0.08em] text-[#98A2B3] uppercase">
            {match.tournament}
          </p>
          <p className="mt-0.5 text-[11px] text-[#667085]">
            {match.matchNumber} · {match.format}
          </p>
        </div>

        {isLive ? (
          <Badge variant="live" pulseDot>Live</Badge>
        ) : isBreak ? (
          <Badge variant="amber">Break</Badge>
        ) : isUpcoming ? (
          <Badge variant="neutral">Upcoming</Badge>
        ) : (
          <Badge variant="green">Result</Badge>
        )}
      </div>

      {/* Teams */}
      <div className="mt-4 flex-1 space-y-2.5">
        {[match.homeTeam, match.awayTeam].map((team) => (
          <div key={team.id} className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <TeamCrest code={team.code} accentHex={team.accentHex} secondaryHex={team.secondaryHex} size="sm" />
              <span
                className={`truncate text-sm font-medium ${
                  isCompleted ? 'text-[#CBD5E1]' : 'text-[#F5F7FA]'
                }`}
              >
                {team.shortName}
              </span>
            </div>

            {isUpcoming ? (
              <span className="text-xs text-[#667085]">—</span>
            ) : (
              <div className="flex items-baseline gap-1.5 text-right tabular-nums">
                <span className="font-score text-2xl leading-none font-bold text-[#F5F7FA]">
                  {team.score ?? '—'}
                </span>
                {team.overs ? (
                  <span className="text-[11px] text-[#667085]">({team.overs})</span>
                ) : null}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Footer Status */}
      <div className="mt-4 border-t border-white/[0.07] pt-3">
        <div className="flex items-center justify-between gap-2">
          <p
            className={`truncate text-xs font-medium ${
              isLive
                ? 'text-[#39D98A]'
                : isBreak
                  ? 'text-[#FBBF24]'
                  : isUpcoming
                    ? 'text-[#98A2B3]'
                    : 'text-[#CBD5E1]'
            }`}
          >
            {match.statusLine}
          </p>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#667085] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#C7F464]" />
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-[#667085]">
          <span className="flex min-w-0 items-center gap-1">
            {isUpcoming ? (
              <CalendarClock className="h-3 w-3 shrink-0" />
            ) : (
              <MapPin className="h-3 w-3 shrink-0" />
            )}
            <span className="truncate">{isUpcoming ? match.dateTimeLabel : match.venue}</span>
          </span>
          {match.runRate ? (
            <span className="shrink-0 tabular-nums">CRR {match.runRate.toFixed(2)}</span>
          ) : null}
        </div>
      </div>
    </Link>
  );
}
