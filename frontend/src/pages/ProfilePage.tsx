import { LogOut, Trophy, User } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';

export function ProfilePage() {
  const handleLogoutClick = () => {
    toast.info('No active auth session', {
      description: 'Sign out will clear your JWT session once backend auth is enabled.',
    });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 animate-fade-up">
      <div className="flex flex-col gap-4 rounded-3xl border border-white/[0.08] bg-[#101622] p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#C7F464]/40 bg-[#0B101A] text-[#C7F464]">
            <User className="h-7 w-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-bold text-[#F5F7FA]">Guest Preview</h1>
              <Badge variant="demo">Not signed in</Badge>
            </div>
            <p className="mt-1 text-sm text-[#98A2B3]">
              Profile shell preview · Connect an account in Phase 3 to save stats.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/login"
            className="inline-flex h-9 items-center rounded-xl bg-[#C7F464] px-4 text-xs font-semibold text-[#080B12] hover:bg-[#d4fa7d]"
          >
            Sign in
          </Link>
          <Button variant="secondary" size="sm" onClick={handleLogoutClick}>
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/[0.08] bg-[#101622] p-5">
          <p className="text-[10px] font-semibold tracking-[0.1em] text-[#667085] uppercase">
            Demo Rank
          </p>
          <p className="mt-2 font-score text-4xl font-bold text-[#C7F464]">#8</p>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-[#101622] p-5">
          <p className="text-[10px] font-semibold tracking-[0.1em] text-[#667085] uppercase">
            Demo Points
          </p>
          <p className="mt-2 font-score text-4xl font-bold text-[#F5F7FA]">3,780</p>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-[#101622] p-5">
          <p className="text-[10px] font-semibold tracking-[0.1em] text-[#667085] uppercase">
            Demo Accuracy
          </p>
          <p className="mt-2 font-score text-4xl font-bold text-[#39D98A]">69.6%</p>
        </div>
      </div>

      <div className="flex items-center justify-between rounded-2xl border border-white/[0.08] bg-[#101622] p-5">
        <div className="flex items-center gap-3">
          <Trophy className="h-5 w-5 text-[#C7F464]" />
          <p className="text-sm text-[#CBD5E1]">Compare your demo standing on the global board.</p>
        </div>
        <Link
          to="/leaderboard"
          className="text-xs font-semibold text-[#C7F464] hover:underline whitespace-nowrap"
        >
          Open Leaderboard
        </Link>
      </div>
    </div>
  );
}
