import { ArrowRight, Calendar } from 'lucide-react';
import { Link } from 'react-router-dom';
import { FeatureShowcase } from '../components/home/FeatureShowcase';
import { HeroSection } from '../components/home/HeroSection';
import { MatchCard } from '../components/home/MatchCard';
import { DEMO_FEATURED_MATCH, DEMO_MATCH_SUMMARIES } from '../data/mockMatches';

export function HomePage() {
  const liveAndBreak = DEMO_MATCH_SUMMARIES.filter(
    (m) => m.status === 'live' || m.status === 'innings_break',
  );
  const upcoming = DEMO_MATCH_SUMMARIES.filter((m) => m.status === 'upcoming');
  const completed = DEMO_MATCH_SUMMARIES.filter((m) => m.status === 'completed');

  return (
    <div className="space-y-14 sm:space-y-16">
      <HeroSection featuredMatch={DEMO_FEATURED_MATCH} />

      {/* Live & In-Progress Fixtures */}
      <section aria-labelledby="live-matches-heading" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.14em] text-[#FF7A84] uppercase">
              On Air Now · Demo Feed
            </p>
            <h2
              id="live-matches-heading"
              className="mt-1 font-display text-2xl font-bold tracking-tight text-[#F5F7FA]"
            >
              Live Matches
            </h2>
          </div>
          <Link
            to="/matches"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#C7F464] hover:underline"
          >
            All fixtures
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {liveAndBreak.map((match) => (
            <MatchCard key={match.id} match={match} />
          ))}
        </div>
      </section>

      {/* Upcoming & Recent Results Split */}
      <section className="grid gap-8 lg:grid-cols-[1.35fr_0.65fr]">
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#C7F464]" />
            <h2 className="font-display text-xl font-bold text-[#F5F7FA]">Upcoming Fixtures</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {upcoming.map((match) => (
              <MatchCard key={match.id} match={match} />
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="font-display text-xl font-bold text-[#F5F7FA]">Recent Result</h2>
          {completed.map((match) => (
            <MatchCard key={match.id} match={match} />
          ))}
        </div>
      </section>

      <FeatureShowcase />
    </div>
  );
}
