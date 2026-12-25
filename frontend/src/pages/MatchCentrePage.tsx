import { MessageSquare, Sparkles, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AskMatchPanel } from '../components/assistant/AskMatchPanel';
import { FanChatPanel } from '../components/chat/FanChatPanel';
import { CommentaryTimeline } from '../components/match/CommentaryTimeline';
import { CurrentPlayersBar } from '../components/match/CurrentPlayersBar';
import { InningsSummaryCard } from '../components/match/InningsSummaryCard';
import { MatchHeader } from '../components/match/MatchHeader';
import { MatchStatsPanel } from '../components/match/MatchStatsPanel';
import { MatchTabs, type MatchTabId } from '../components/match/MatchTabs';
import { OverviewPanel } from '../components/match/OverviewPanel';
import { RecentOversStrip } from '../components/match/RecentOversStrip';
import { Scoreboard } from '../components/match/Scoreboard';
import { ScorecardTable } from '../components/match/ScorecardTable';
import { PredictionsView } from '../components/predictions/PredictionsView';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { loadPublicScorecardOffline, savePublicScorecardOffline } from '../lib/offlineScorecard';
import { authorizedFetch, connectMatchSocket } from '../lib/realtime';
import { matchService } from '../services/matchService';
import type { CommentaryItem, MatchDetail } from '../types/cricket';

export function MatchCentrePage() {
  const { slug } = useParams<{ slug?: string }>();
  const [match, setMatch] = useState<MatchDetail | null>(null);
  const [liveCommentary, setLiveCommentary] = useState<CommentaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<MatchTabId>('overview');
  const [railTab, setRailTab] = useState<'ai' | 'chat'>('ai');

  const loadMatchData = useCallback(async () => {
    const cacheKey = slug || 'featured';
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const cached = await loadPublicScorecardOffline(cacheKey);
      if (cached) {
        setMatch(cached.match);
        setCachedAt(cached.savedAt);
        setIsOffline(true);
        setLoading(false);
        return;
      }
    }

    try {
      const data = await matchService.getMatchBySlug(slug);
      if (data) {
        setMatch(data);
        setIsOffline(false);
        const savedAt = await savePublicScorecardOffline(cacheKey, data);
        if (savedAt) setCachedAt(savedAt);
      }
    } catch {
      const cached = await loadPublicScorecardOffline(cacheKey);
      if (cached) {
        setMatch(cached.match);
        setCachedAt(cached.savedAt);
        setIsOffline(true);
      }
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    setLoading(true);
    void loadMatchData();
  }, [loadMatchData]);

  useEffect(() => {
    const onOffline = () => setIsOffline(true);
    const onOnline = () => {
      setIsOffline(false);
      void loadMatchData();
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [loadMatchData]);

  useEffect(() => {
    if (!match) return;
    const matchId = match.isFeatured ? 'demo' : match.slug;

    void authorizedFetch(`/api/ai/commentary/${matchId}?limit=40`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { commentary?: Array<{
        id: string;
        sequence_number: number;
        innings: number;
        over_number: number;
        ball_number: number;
        batter_name: string;
        bowler_name: string;
        runs_batter: number;
        runs_extras: number;
        extra_type: string | null;
        is_wicket: boolean;
        commentary_text: string;
      }> } | null) => {
        if (!body?.commentary) return;
        const mapped: CommentaryItem[] = body.commentary.map((c, idx) => ({
          id: c.id,
          overBall: `${c.over_number}.${c.ball_number}`,
          overNumber: c.over_number,
          innings: c.innings,
          bowler: c.bowler_name,
          batter: c.batter_name,
          runs: c.runs_batter + c.runs_extras,
          type: c.is_wicket
            ? 'wicket'
            : c.extra_type
              ? 'extra'
              : c.runs_batter === 6
                ? 'six'
                : c.runs_batter === 4
                  ? 'four'
                  : c.runs_batter === 0
                    ? 'dot'
                    : 'single',
          badgeLabel: c.is_wicket ? 'OUT' : c.extra_type ? c.extra_type.toUpperCase() : String(c.runs_batter),
          title: `${c.bowler_name} to ${c.batter_name}`,
          description: c.commentary_text,
          isNew: idx === 0,
        }));
        setLiveCommentary(mapped);
      })
      .catch(() => {});

    return connectMatchSocket({
      matchSlug: matchId,
      onEvent: (event) => {
        if (event.type === 'commentary:new') {
          const c = event.data as {
            id: string;
            over_number: number;
            ball_number: number;
            batter_name: string;
            bowler_name: string;
            runs_batter: number;
            runs_extras: number;
            extra_type: string | null;
            is_wicket: boolean;
            commentary_text: string;
          };
          const item: CommentaryItem = {
            id: c.id,
            overBall: `${c.over_number}.${c.ball_number}`,
            overNumber: c.over_number,
            innings: 1,
            bowler: c.bowler_name,
            batter: c.batter_name,
            runs: c.runs_batter + c.runs_extras,
            type: c.is_wicket
              ? 'wicket'
              : c.extra_type
                ? 'extra'
                : c.runs_batter === 6
                  ? 'six'
                  : c.runs_batter === 4
                    ? 'four'
                    : c.runs_batter === 0
                      ? 'dot'
                      : 'single',
            badgeLabel: c.is_wicket ? 'OUT' : c.extra_type ? c.extra_type.toUpperCase() : String(c.runs_batter),
            title: `${c.bowler_name} to ${c.batter_name}`,
            description: c.commentary_text,
            isNew: true,
          };
          setLiveCommentary((prev) =>
            prev.some((x) => x.id === item.id) ? prev : [item, ...prev],
          );
        }
      },
    });
  }, [match]);

  if (loading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-14 w-2/3" />
        <Skeleton className="h-56 w-full rounded-3xl" />
        <div className="grid gap-3 md:grid-cols-2">
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!match) {
    return (
      <EmptyState
        icon={<Sparkles className="h-5 w-5" />}
        title="Match not found"
        description="The requested fixture could not be located in the current demo schedule."
        action={
          <Link
            to="/matches"
            className="inline-flex h-10 items-center rounded-xl bg-[#C7F464] px-4 text-sm font-semibold text-[#080B12]"
          >
            Browse Matches
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6 animate-fade-up">
      <MatchHeader match={match} />

      {isOffline ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-2.5 text-xs text-[#FCD34D]"
        >
          <span className="inline-flex items-center gap-2 font-semibold">
            <WifiOff className="h-3.5 w-3.5" />
            OFFLINE — Showing last saved scorecard (not live)
          </span>
          <div className="flex items-center gap-2">
            <Badge variant="amber">Offline Cache</Badge>
            {cachedAt ? (
              <span className="text-[11px] text-[#FDE68A]">
                Last updated: {new Date(cachedAt).toLocaleTimeString()}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      {!match.isFeatured ? (
        <div className="rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/[0.08] px-4 py-2.5 text-xs text-[#FCD34D]">
          Preview notice: Detailed ball-by-ball commentary, scorecard, and charts are currently
          populated with the featured demo match dataset while multi-match backend feeds connect in
          Phase 3.
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1fr_360px] xl:items-start">
        {/* Primary Broadcast Lane */}
        <div className="min-w-0 space-y-5">
          <Scoreboard match={match} />

          <CurrentPlayersBar batters={match.activeBatters} bowler={match.currentBowler} />

          <RecentOversStrip
            currentOverBalls={match.recentBalls}
            previousOverBalls={match.previousOverBalls}
            currentOverNumber={match.overs.split('.')[0] ?? '17'}
          />

          <div className="pt-1">
            <MatchTabs activeTab={activeTab} onChange={setActiveTab} />

            <div className="mt-5">
              {activeTab === 'overview' ? (
                <div className="space-y-6">
                  <InningsSummaryCard matchId={match.isFeatured ? 'demo' : match.slug} innings={1} />
                  <OverviewPanel
                    match={match}
                    onJumpToCommentary={() => setActiveTab('commentary')}
                  />
                </div>
              ) : activeTab === 'commentary' ? (
                <CommentaryTimeline
                  items={liveCommentary.length > 0 ? liveCommentary : match.commentary}
                />
              ) : activeTab === 'scorecard' ? (
                <ScorecardTable scorecards={match.scorecards} />
              ) : activeTab === 'stats' ? (
                <MatchStatsPanel match={match} />
              ) : (
                <PredictionsView match={match} />
              )}
            </div>
          </div>
        </div>

        {/* Sticky Companion Rail (Ask AI + Fan Chat) */}
        <aside className="space-y-3 xl:sticky xl:top-20">
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-[#101622] p-1">
            <button
              type="button"
              onClick={() => setRailTab('ai')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
                railTab === 'ai'
                  ? 'bg-[#C7F464] text-[#080B12]'
                  : 'text-[#98A2B3] hover:text-[#F5F7FA]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Ask AI
            </button>
            <button
              type="button"
              onClick={() => setRailTab('chat')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors ${
                railTab === 'chat'
                  ? 'bg-[#F5F7FA] text-[#080B12]'
                  : 'text-[#98A2B3] hover:text-[#F5F7FA]'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Fan Chat
            </button>
          </div>

          {railTab === 'ai' ? (
            <AskMatchPanel match={match} compact />
          ) : (
            <FanChatPanel
              matchSlug={match.isFeatured ? 'demo' : match.slug}
              matchLabel={`${match.homeTeam.code} v ${match.awayTeam.code}`}
              compact
            />
          )}
        </aside>
      </div>
    </div>
  );
}
