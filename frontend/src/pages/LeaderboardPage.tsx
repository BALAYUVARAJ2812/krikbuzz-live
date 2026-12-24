import { Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { LeaderboardTable } from '../components/leaderboard/LeaderboardTable';
import { PodiumTopThree } from '../components/leaderboard/PodiumTopThree';
import { Badge } from '../components/ui/Badge';
import { Skeleton } from '../components/ui/Skeleton';
import { matchService } from '../services/matchService';
import type { LeaderboardEntry } from '../types/cricket';

export function LeaderboardPage() {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void matchService.getLeaderboard().then((data) => {
      if (!active) return;
      setEntries(data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-8 animate-fade-up">
      <div className="border-b border-white/[0.08] pb-6">
        <div className="flex items-center gap-2">
          <Badge variant="lime">
            <Trophy className="h-3 w-3" /> Season Rankings
          </Badge>
          <Badge variant="demo">Demo Data</Badge>
        </div>
        <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#F5F7FA]">
          Predictor Leaderboard
        </h1>
        <p className="mt-1.5 text-sm text-[#98A2B3]">
          Top cricket minds ranked by total points, prediction accuracy, and live hot streaks.
        </p>
      </div>

      {loading ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Skeleton className="h-56 rounded-2xl" />
            <Skeleton className="h-64 rounded-2xl" />
            <Skeleton className="h-52 rounded-2xl" />
          </div>
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      ) : (
        <>
          <PodiumTopThree entries={entries} />
          <LeaderboardTable entries={entries} />
        </>
      )}
    </div>
  );
}
