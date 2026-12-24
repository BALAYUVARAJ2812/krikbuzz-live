import { ArrowRight, Play, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { MatchDetail } from '../../types/cricket';
import { Badge } from '../ui/Badge';
import { FeaturedMatchBanner } from './FeaturedMatchBanner';

interface HeroSectionProps {
  featuredMatch: MatchDetail;
}

export function HeroSection({ featuredMatch }: HeroSectionProps) {
  return (
    <section className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-[#0B101A] kb-pitch-grid">
      <div
        className="pointer-events-none absolute -top-28 right-[-8%] h-80 w-80 rounded-full bg-[#C7F464]/[0.07] blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-24 left-[10%] h-64 w-64 rounded-full bg-[#39D98A]/[0.06] blur-3xl"
        aria-hidden="true"
      />

      <div className="relative grid items-center gap-8 px-5 py-8 sm:px-8 sm:py-12 lg:grid-cols-[1.08fr_0.92fr] lg:gap-10 lg:px-10 lg:py-14">
        <div className="animate-fade-up">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="lime">Broadcast Experience</Badge>
            <Badge variant="live" pulseDot>3 Active Fixtures</Badge>
          </div>

          <h1 className="mt-5 font-display text-4xl leading-[1.05] font-bold tracking-tight text-[#F5F7FA] sm:text-5xl lg:text-[54px]">
            Every ball.
            <span className="block text-[#C7F464]">Sharp as a broadcast.</span>
          </h1>

          <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-[#98A2B3] sm:text-base">
            Follow live scores, ball-by-ball commentary, win-probability swings, fan discussions,
            and context-aware match insights inside one focused cricket command centre.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              to="/matches"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#C7F464] px-5 text-sm font-semibold text-[#080B12] transition-all hover:bg-[#d4fa7d] active:scale-[0.98]"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Explore Live Matches
            </Link>
            <Link
              to="/predictions"
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/12 bg-[#101622]/90 px-5 text-sm font-medium text-[#F5F7FA] transition-all hover:border-white/25 hover:bg-[#151D2B] active:scale-[0.98]"
            >
              <TrendingUp className="h-4 w-4 text-[#39D98A]" />
              Explore Predictions
              <ArrowRight className="h-3.5 w-3.5 text-[#98A2B3]" />
            </Link>
          </div>

          <dl className="mt-8 grid max-w-md grid-cols-3 gap-4 border-t border-white/[0.08] pt-5">
            <div>
              <dt className="text-[11px] font-medium tracking-wider text-[#98A2B3] uppercase">
                Formats
              </dt>
              <dd className="mt-1 font-score text-2xl font-bold text-[#F5F7FA]">T20 · ODI · Test</dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium tracking-wider text-[#98A2B3] uppercase">
                Match Feed
              </dt>
              <dd className="mt-1 font-score text-2xl font-bold text-[#39D98A]">Ball-by-Ball</dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium tracking-wider text-[#98A2B3] uppercase">
                Insights
              </dt>
              <dd className="mt-1 font-score text-2xl font-bold text-[#C7F464]">Ask AI</dd>
            </div>
          </dl>
        </div>

        <FeaturedMatchBanner match={featuredMatch} />
      </div>
    </section>
  );
}
