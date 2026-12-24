import { Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AskMatchPanel } from '../components/assistant/AskMatchPanel';
import { Badge } from '../components/ui/Badge';
import { DEMO_FEATURED_MATCH } from '../data/mockMatches';

export function AssistantPage() {
  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col gap-3 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="lime">
              <Sparkles className="h-3 w-3" /> Ask the Match
            </Badge>
            <Badge variant="demo">Demo AI Adapter</Badge>
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#F5F7FA]">
            Cricket AI Match Assistant
          </h1>
          <p className="mt-1.5 text-sm text-[#98A2B3]">
            Grounded in the live match context for{' '}
            <strong className="text-[#F5F7FA]">
              {DEMO_FEATURED_MATCH.homeTeam.code} vs {DEMO_FEATURED_MATCH.awayTeam.code}
            </strong>
            . Replies currently come from a replaceable demo adapter — live LLM integration comes
            in a future phase.
          </p>
        </div>

        <Link
          to={`/matches/${DEMO_FEATURED_MATCH.slug}`}
          className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#101622] px-4 text-xs font-semibold text-[#F5F7FA] hover:border-[#C7F464]/40 hover:text-[#C7F464]"
        >
          View Match Centre
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <AskMatchPanel match={DEMO_FEATURED_MATCH} />

        <aside className="space-y-4">
          <div className="rounded-2xl border border-white/[0.08] bg-[#101622] p-5">
            <h2 className="font-display text-sm font-semibold text-[#F5F7FA]">Attached Context</h2>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-[#667085]">Match</dt>
                <dd className="font-medium text-[#F5F7FA]">
                  {DEMO_FEATURED_MATCH.homeTeam.code} vs {DEMO_FEATURED_MATCH.awayTeam.code}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#667085]">Score</dt>
                <dd className="font-semibold text-[#C7F464] tabular-nums">
                  {DEMO_FEATURED_MATCH.currentScore} ({DEMO_FEATURED_MATCH.overs})
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#667085]">CRR / RRR</dt>
                <dd className="font-medium text-[#F5F7FA] tabular-nums">
                  {DEMO_FEATURED_MATCH.runRate.toFixed(2)} /{' '}
                  {DEMO_FEATURED_MATCH.requiredRunRate?.toFixed(2)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#667085]">Venue</dt>
                <dd className="text-right font-medium text-[#CBD5E1]">{DEMO_FEATURED_MATCH.city}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#101622] p-5 text-xs leading-relaxed text-[#98A2B3]">
            <h2 className="font-display text-sm font-semibold text-[#F5F7FA]">Honest AI Notice</h2>
            <p className="mt-2">
              No external LLM API key is connected yet. The frontend calls{' '}
              <code className="text-[#CBD5E1]">matchService.askMatchAssistant()</code> so swapping
              in <code className="text-[#CBD5E1]">/api/v1/ai</code> later requires zero UI rewrites.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
