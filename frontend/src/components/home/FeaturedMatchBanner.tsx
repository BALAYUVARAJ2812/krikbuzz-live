import { ArrowUpRight, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { MatchDetail } from '../../types/cricket';
import { Badge } from '../ui/Badge';
import { TeamCrest } from '../ui/TeamCrest';

interface FeaturedMatchBannerProps {
  match: MatchDetail;
}

export function FeaturedMatchBanner({ match }: FeaturedMatchBannerProps) {
  return (
    <div className="animate-fade-up rounded-2xl border border-white/[0.1] bg-[#101622]/95 p-5 shadow-2xl shadow-black/40 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-3.5">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold tracking-[0.12em] text-[#98A2B3] uppercase">
            {match.tournament}
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-[#667085]">
            <MapPin className="h-3 w-3 shrink-0" />
            <span className="truncate">{match.venue}, {match.city}</span>
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <Badge variant="demo">Demo</Badge>
          <Badge variant="live" pulseDot>Live</Badge>
        </div>
      </div>

      {/* Broadcast Score Lines */}
      <div className="mt-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <TeamCrest
              code={match.awayTeam.code}
              accentHex={match.awayTeam.accentHex}
              secondaryHex={match.awayTeam.secondaryHex}
              size="md"
            />
            <div className="min-w-0">
              <p className="truncate font-display text-base font-semibold text-[#98A2B3]">
                {match.awayTeam.name}
              </p>
              <p className="text-[11px] text-[#667085]">1st Innings</p>
            </div>
          </div>
          <div className="text-right">
            <p className="font-score text-3xl leading-none font-bold text-[#98A2B3]">
              {match.awayTeam.score}
            </p>
            <p className="mt-0.5 text-[11px] text-[#667085] tabular-nums">
              {match.awayTeam.overs} ov
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#C7F464]/20 bg-[#C7F464]/[0.05] px-3 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <TeamCrest
              code={match.homeTeam.code}
              accentHex={match.homeTeam.accentHex}
              secondaryHex={match.homeTeam.secondaryHex}
              size="md"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="truncate font-display text-base font-bold text-[#F5F7FA]">
                  {match.homeTeam.name}
                </p>
                <span className="h-1.5 w-1.5 rounded-full bg-[#C7F464]" aria-hidden="true" />
              </div>
              <p className="text-[11px] text-[#C7F464]/90">Batting · Target {match.target}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="font-score text-4xl leading-none font-extrabold text-[#F5F7FA]">
              {match.homeTeam.score}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-[#C7F464] tabular-nums">
              {match.homeTeam.overs} ov
            </p>
          </div>
        </div>
      </div>

      {/* Status + Rates */}
      <p className="mt-4 text-sm font-semibold text-[#39D98A]">{match.statusLine}</p>

      <div className="mt-4 grid grid-cols-3 gap-2 border-y border-white/[0.07] py-3 text-center">
        <div>
          <p className="text-[10px] font-medium tracking-wider text-[#667085] uppercase">CRR</p>
          <p className="mt-0.5 font-score text-xl font-bold text-[#F5F7FA]">{match.runRate.toFixed(2)}</p>
        </div>
        <div className="border-x border-white/[0.07]">
          <p className="text-[10px] font-medium tracking-wider text-[#667085] uppercase">RRR</p>
          <p className="mt-0.5 font-score text-xl font-bold text-[#C7F464]">
            {match.requiredRunRate?.toFixed(2) ?? '—'}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-medium tracking-wider text-[#667085] uppercase">Win Edge</p>
          <p className="mt-0.5 font-score text-xl font-bold text-[#39D98A]">
            {match.homeTeam.code} {match.prediction.homeWinPct}%
          </p>
        </div>
      </div>

      {/* Mini Win Prob Bar */}
      <div className="mt-4 flex h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
        <div
          className="h-full bg-[#39D98A] transition-all duration-500"
          style={{ width: `${match.prediction.homeWinPct}%` }}
        />
        <div
          className="h-full bg-[#FACC15]/80 transition-all duration-500"
          style={{ width: `${match.prediction.awayWinPct}%` }}
        />
      </div>

      <Link
        to={`/matches/${match.slug}`}
        className="mt-5 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#F5F7FA] text-sm font-semibold text-[#080B12] transition-all hover:bg-[#C7F464] active:scale-[0.98]"
      >
        Open Match Centre
        <ArrowUpRight className="h-4 w-4" />
      </Link>
    </div>
  );
}
