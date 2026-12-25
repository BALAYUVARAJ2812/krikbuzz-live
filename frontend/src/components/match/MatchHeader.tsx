import { ArrowLeft, MapPin, Share2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import type { MatchDetail } from '../../types/cricket';
import { Badge } from '../ui/Badge';
import { WicketAlertsToggle } from './WicketAlertsToggle';

interface MatchHeaderProps {
  match: MatchDetail;
}

export function MatchHeader({ match }: MatchHeaderProps) {
  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Match link copied to clipboard');
    } catch {
      toast.info('Copy this page URL from your browser address bar');
    }
  };

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <Link
          to="/matches"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#98A2B3] transition-colors hover:text-[#C7F464]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Matches
        </Link>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          {match.status === 'live' ? (
            <Badge variant="live" pulseDot>Live</Badge>
          ) : match.status === 'innings_break' ? (
            <Badge variant="amber">Innings Break</Badge>
          ) : match.status === 'upcoming' ? (
            <Badge variant="neutral">Upcoming</Badge>
          ) : (
            <Badge variant="green">Completed</Badge>
          )}
          <Badge variant="neutral">{match.format}</Badge>
          <Badge variant="demo">Demo Feed</Badge>
          <span className="text-xs font-medium text-[#98A2B3]">
            {match.tournament} · {match.matchNumber}
          </span>
        </div>

        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#667085]">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3 w-3" />
            {match.venue}
            {match.city ? `, ${match.city}` : ''}
          </span>
          <span>· {match.toss}</span>
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
        <WicketAlertsToggle matchSlug={match.isFeatured ? 'demo' : match.slug} />
        <button
          type="button"
          onClick={() => void handleShare()}
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#101622] px-3.5 text-xs font-medium text-[#F5F7FA] transition-colors hover:border-white/20 hover:bg-[#151D2B]"
        >
          <Share2 className="h-3.5 w-3.5 text-[#C7F464]" />
          Share Match
        </button>
      </div>
    </div>
  );
}
