import { Trophy } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { LeaderboardTable } from '../components/leaderboard/LeaderboardTable';
import { PodiumTopThree } from '../components/leaderboard/PodiumTopThree';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { useAuth } from '../context/AuthContext';
import { authorizedFetch, connectMatchSocket } from '../lib/realtime';
import { matchService } from '../services/matchService';
import type { LeaderboardEntry } from '../types/cricket';

interface ApiLeaderboardRow {
  rank: number;
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  points: number;
  total_predictions: number;
  total_settled: number;
  total_won: number;
  accuracy_pct: number;
}

const ACCENTS = ['#C7F464', '#39D98A', '#60A5FA', '#F59E0B', '#A78BFA', '#F472B6', '#38BDF8'];

function mapApiRowToEntry(row: ApiLeaderboardRow, idx: number, currentUserId?: string): LeaderboardEntry {
  const initials = (row.display_name || row.username || 'KB')
    .split(/\s+/)
    .map((p) => p[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return {
    rank: row.rank,
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    avatarInitials: initials || 'KB',
    accentHex: ACCENTS[idx % ACCENTS.length] ?? '#C7F464',
    points: row.points,
    correctPredictions: row.total_won,
    totalPredictions: row.total_predictions,
    accuracyPct: row.accuracy_pct,
    movement: 'same',
    movementBy: 0,
    streak: 0,
    isCurrentUser: Boolean(currentUserId && row.id === currentUserId),
  };
}

export function LeaderboardPage() {
  const { user } = useAuth();
  const [scope, setScope] = useState<'overall' | 'match'>('overall');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [isLiveDb, setIsLiveDb] = useState(false);

  const loadLeaderboard = useCallback(async () => {
    setLoading(true);
    try {
      const path =
        scope === 'match' ? '/api/v1/leaderboard?match=demo&limit=25' : '/api/v1/leaderboard?limit=25';
      const res = await authorizedFetch(path);

      if (res.ok) {
        const data = (await res.json()) as { leaderboard: ApiLeaderboardRow[] };
        setEntries(data.leaderboard.map((row, i) => mapApiRowToEntry(row, i, user?.id)));
        setIsLiveDb(true);
        return;
      }
    } catch {
      // Fallback transparently to clearly-labeled demo standings when DB is unavailable
    } finally {
      setLoading(false);
    }

    const demo = await matchService.getLeaderboard();
    setEntries(demo);
    setIsLiveDb(false);
  }, [scope, user?.id]);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  // Live WS leaderboard updates (no manual refresh required!)
  useEffect(() => {
    return connectMatchSocket({
      matchSlug: 'demo',
      onEvent: (event) => {
        if (event.type === 'leaderboard:update') {
          const payload = event.data as {
            matchLeaderboard?: ApiLeaderboardRow[];
            overallLeaderboard?: ApiLeaderboardRow[];
          };
          const rows = scope === 'match' ? payload.matchLeaderboard : payload.overallLeaderboard;
          if (Array.isArray(rows)) {
            setEntries(rows.map((row, i) => mapApiRowToEntry(row, i, user?.id)));
            setIsLiveDb(true);
          }
        }
      },
    });
  }, [scope, user?.id]);

  const myEntry = entries.find((e) => e.isCurrentUser);

  return (
    <div className="space-y-8 animate-fade-up">
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="lime">
              <Trophy className="h-3 w-3" /> Season Rankings
            </Badge>
            <Badge variant={isLiveDb ? 'green' : 'demo'} pulseDot={isLiveDb}>
              {isLiveDb ? 'Live Supabase' : 'Demo Standings'}
            </Badge>
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#F5F7FA]">
            Predictor Leaderboard
          </h1>
          <p className="mt-1.5 text-sm text-[#98A2B3]">
            Rankings update automatically via WebSocket whenever an over finishes scoring.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#101622] p-1">
          <button
            type="button"
            onClick={() => setScope('overall')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              scope === 'overall' ? 'bg-[#C7F464] text-[#080B12]' : 'text-[#98A2B3] hover:text-[#F5F7FA]'
            }`}
          >
            Overall
          </button>
          <button
            type="button"
            onClick={() => setScope('match')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              scope === 'match' ? 'bg-[#C7F464] text-[#080B12]' : 'text-[#98A2B3] hover:text-[#F5F7FA]'
            }`}
          >
            Demo Match
          </button>
        </div>
      </div>

      {myEntry ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#C7F464]/30 bg-[#C7F464]/[0.07] px-5 py-3.5 text-sm">
          <span className="text-[#F5F7FA]">
            Your rank:{' '}
            <strong className="font-score text-xl text-[#C7F464]">#{myEntry.rank}</strong> ·{' '}
            {myEntry.points.toLocaleString()} pts ({myEntry.correctPredictions}/
            {myEntry.totalPredictions} correct)
          </span>
          <span className="text-xs font-semibold text-[#39D98A]">
            {myEntry.accuracyPct.toFixed(1)}% accuracy
          </span>
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Skeleton className="h-56 rounded-2xl" />
            <Skeleton className="h-64 rounded-2xl" />
            <Skeleton className="h-52 rounded-2xl" />
          </div>
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      ) : entries.length === 0 ? (
        <EmptyState
          icon={<Trophy className="h-5 w-5" />}
          title="No scored predictions yet"
          description="Submit an upcoming over prediction on the match page to appear on this leaderboard."
        />
      ) : (
        <>
          <PodiumTopThree entries={entries} />
          <LeaderboardTable entries={entries} />
        </>
      )}
    </div>
  );
}
