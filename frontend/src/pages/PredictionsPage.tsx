import { TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PredictionsView } from '../components/predictions/PredictionsView';
import { Badge } from '../components/ui/Badge';
import { DEMO_FEATURED_MATCH } from '../data/mockMatches';

export function PredictionsPage() {
  return (
    <div className="space-y-7 animate-fade-up">
      <div className="flex flex-col gap-3 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="lime">
              <TrendingUp className="h-3 w-3" /> Predictions
            </Badge>
            <Badge variant="demo">Demo Model</Badge>
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#F5F7FA]">
            Match Predictions & Polls
          </h1>
          <p className="mt-1.5 text-sm text-[#98A2B3]">
            Win probability curves, chase projections, and over-by-over fan polls for{' '}
            <strong className="text-[#F5F7FA]">
              {DEMO_FEATURED_MATCH.homeTeam.code} vs {DEMO_FEATURED_MATCH.awayTeam.code}
            </strong>
            .
          </p>
        </div>

        <Link
          to={`/matches/${DEMO_FEATURED_MATCH.slug}`}
          className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#101622] px-4 text-xs font-semibold text-[#F5F7FA] hover:border-[#C7F464]/40 hover:text-[#C7F464]"
        >
          Open Match Centre
        </Link>
      </div>

      <PredictionsView match={DEMO_FEATURED_MATCH} />
    </div>
  );
}
