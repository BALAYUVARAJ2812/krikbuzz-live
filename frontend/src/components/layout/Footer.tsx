import { Link } from 'react-router-dom';
import { useBackendHealth } from '../../hooks/useBackendHealth';
import { BrandLogo } from './TopNav';

export function Footer() {
  const { health, loading } = useBackendHealth();

  return (
    <footer className="mt-16 border-t border-white/[0.08] bg-[#06090F]">
      <div className="mx-auto max-w-7xl px-4 py-10 pb-24 sm:px-6 lg:px-8 lg:pb-10">
        <div className="grid gap-8 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <BrandLogo />
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#98A2B3]">
              A broadcast-grade live cricket match centre pairing ball-by-ball precision with
              predictive intelligence and fan community.
            </p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#101622] px-3 py-1 text-[11px] text-[#98A2B3]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  loading
                    ? 'bg-[#98A2B3]'
                    : health
                      ? 'bg-[#39D98A]'
                      : 'bg-[#F59E0B]'
                }`}
                aria-hidden="true"
              />
              <span>
                API{' '}
                {loading
                  ? 'checking...'
                  : health
                    ? `online · DB ${health.database.status.replace('_', ' ')}`
                    : 'offline (demo UI active)'}
              </span>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-[0.12em] text-[#F5F7FA] uppercase">
              Match Centre
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-[#98A2B3]">
              <li><Link to="/matches" className="hover:text-[#F5F7FA] transition-colors">Live Matches</Link></li>
              <li><Link to="/matches/ind-vs-aus-3rd-t20i" className="hover:text-[#F5F7FA] transition-colors">Featured Match</Link></li>
              <li><Link to="/predictions" className="hover:text-[#F5F7FA] transition-colors">Predictions</Link></li>
              <li><Link to="/leaderboard" className="hover:text-[#F5F7FA] transition-colors">Leaderboard</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-[0.12em] text-[#F5F7FA] uppercase">
              Community
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-[#98A2B3]">
              <li><Link to="/chat" className="hover:text-[#F5F7FA] transition-colors">Fan Chat</Link></li>
              <li><Link to="/assistant" className="hover:text-[#F5F7FA] transition-colors">Ask the Match AI</Link></li>
              <li><Link to="/login" className="hover:text-[#F5F7FA] transition-colors">Sign in</Link></li>
              <li><Link to="/register" className="hover:text-[#F5F7FA] transition-colors">Create account</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold tracking-[0.12em] text-[#F5F7FA] uppercase">
              Data Notice
            </h3>
            <p className="mt-3 text-xs leading-relaxed text-[#98A2B3]">
              Scores, commentary, leaderboard entries, and AI responses in Phase 2 use clearly
              labeled demonstration data via replaceable adapters while Phase 1 backend health
              remains live.
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-white/[0.06] pt-6 text-xs text-[#667085] sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Krikbuzz Live. Built for speed, clarity, and the love of cricket.</p>
          <p>Phase 2 · Premium UI/UX Foundation</p>
        </div>
      </div>
    </footer>
  );
}
