import { ArrowRight, MessageSquare, Radio, Sparkles, TrendingUp, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';

const CAPABILITIES = [
  {
    index: '01',
    icon: Radio,
    title: 'Ball-by-ball commentary',
    description:
      'Every dot, boundary, wicket, and extra is structured for instant scanning with distinct broadcast color cues.',
    to: '/matches/ind-vs-aus-3rd-t20i',
    cta: 'Open live feed',
  },
  {
    index: '02',
    icon: TrendingUp,
    title: 'Smart match predictions',
    description:
      'Dynamic win probability shifts, projected totals, and quick over-by-over fan polls separated cleanly from actual scores.',
    to: '/predictions',
    cta: 'View predictions',
  },
  {
    index: '03',
    icon: Sparkles,
    title: 'Ask the Match AI',
    description:
      'A cricket-native expert assistant wired to live match context — run rates, batter matchups, and chase equations.',
    to: '/assistant',
    cta: 'Ask a question',
  },
  {
    index: '04',
    icon: MessageSquare,
    title: 'Live fan discussion',
    description:
      'Match-scoped rooms engineered for fast reactions, clear timestamps, and moderator tags without clutter.',
    to: '/chat',
    cta: 'Join match room',
  },
  {
    index: '05',
    icon: Trophy,
    title: 'Predictor leaderboard',
    description:
      'Track global rankings, accuracy percentages, winning streaks, and position movement across tournaments.',
    to: '/leaderboard',
    cta: 'See rankings',
  },
];

export function FeatureShowcase() {
  return (
    <section className="grid gap-8 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
      <div className="lg:sticky lg:top-24">
        <p className="text-[11px] font-semibold tracking-[0.16em] text-[#C7F464] uppercase">
          Built for live cricket
        </p>
        <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#F5F7FA] sm:text-3xl">
          Everything around the crease, organized without noise.
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-[#98A2B3]">
          Instead of cramming dozens of flashing widgets onto one screen, Krikbuzz Live gives each
          moment its own calm, high-contrast lane — from the scoreboard down to the final over poll.
        </p>
      </div>

      <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
        {CAPABILITIES.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.index}
              to={item.to}
              className="group flex flex-col gap-3 py-5 transition-colors hover:bg-white/[0.02] sm:flex-row sm:items-center sm:justify-between sm:px-3"
            >
              <div className="flex items-start gap-4">
                <span className="mt-0.5 font-score text-xl font-bold text-[#667085] tabular-nums">
                  {item.index}
                </span>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#101622] text-[#C7F464]">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-base font-semibold text-[#F5F7FA] group-hover:text-[#C7F464] transition-colors">
                    {item.title}
                  </h3>
                  <p className="mt-1 max-w-md text-sm text-[#98A2B3]">{item.description}</p>
                </div>
              </div>

              <span className="inline-flex shrink-0 items-center gap-1 pl-11 text-xs font-semibold text-[#F5F7FA]/80 transition-colors group-hover:text-[#C7F464] sm:pl-0">
                {item.cta}
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
