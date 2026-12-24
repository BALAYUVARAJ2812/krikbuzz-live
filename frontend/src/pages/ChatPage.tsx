import { MessageSquare } from 'lucide-react';
import { Link } from 'react-router-dom';
import { FanChatPanel } from '../components/chat/FanChatPanel';
import { Badge } from '../components/ui/Badge';
import { DEMO_FEATURED_MATCH } from '../data/mockMatches';

export function ChatPage() {
  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col gap-3 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="live" pulseDot>
              <MessageSquare className="h-3 w-3" /> Match Room
            </Badge>
            <Badge variant="demo">Local Demo Mode</Badge>
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#F5F7FA]">
            Fan Chat
          </h1>
          <p className="mt-1.5 text-sm text-[#98A2B3]">
            Live reactions for{' '}
            <strong className="text-[#F5F7FA]">
              {DEMO_FEATURED_MATCH.homeTeam.code} vs {DEMO_FEATURED_MATCH.awayTeam.code}
            </strong>
            . Messages post locally until WebSocket chat ships in Phase 3+.
          </p>
        </div>

        <Link
          to={`/matches/${DEMO_FEATURED_MATCH.slug}`}
          className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#101622] px-4 text-xs font-semibold text-[#F5F7FA] hover:border-[#C7F464]/40 hover:text-[#C7F464]"
        >
          Back to Scoreboard
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <FanChatPanel
          matchSlug={DEMO_FEATURED_MATCH.slug}
          matchLabel={`${DEMO_FEATURED_MATCH.homeTeam.code} vs ${DEMO_FEATURED_MATCH.awayTeam.code}`}
        />

        <aside className="space-y-4">
          <div className="rounded-2xl border border-white/[0.08] bg-[#101622] p-5">
            <h2 className="font-display text-sm font-semibold text-[#F5F7FA]">Match Snapshot</h2>
            <p className="mt-3 font-score text-4xl font-extrabold text-[#C7F464] tabular-nums">
              {DEMO_FEATURED_MATCH.currentScore}
            </p>
            <p className="mt-0.5 text-xs text-[#98A2B3]">
              {DEMO_FEATURED_MATCH.homeTeam.code} ({DEMO_FEATURED_MATCH.overs} ov) · Target{' '}
              {DEMO_FEATURED_MATCH.target}
            </p>
            <p className="mt-3 text-xs font-semibold text-[#39D98A]">
              {DEMO_FEATURED_MATCH.statusLine}
            </p>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#101622] p-5 text-xs leading-relaxed text-[#98A2B3]">
            <h2 className="font-display text-sm font-semibold text-[#F5F7FA]">Room Guidelines</h2>
            <ul className="mt-2.5 space-y-1.5 list-disc pl-4">
              <li>Keep commentary respectful and match-focused.</li>
              <li>No spam or repeated messages.</li>
              <li>500-character message limit matches the PostgreSQL schema.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
