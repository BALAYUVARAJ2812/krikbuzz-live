import { LogOut, Menu, Radio, Sparkles, TrendingUp, Trophy, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { Badge } from '../ui/Badge';

const NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/matches', label: 'Live Matches', liveDot: true },
  { to: '/predictions', label: 'Predictions' },
  { to: '/leaderboard', label: 'Leaderboard' },
  { to: '/chat', label: 'Fan Chat' },
  { to: '/assistant', label: 'Ask AI', icon: Sparkles },
];

export function BrandLogo() {
  return (
    <Link
      to="/"
      className="group flex shrink-0 items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C7F464]/50 rounded-lg"
    >
      <div className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-[#C7F464] text-[#080B12] transition-transform duration-150 group-hover:scale-105">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2.1" />
          <path
            d="M7.5 6.2c2.8 3.6 2.8 8 0 11.6"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeDasharray="2 2.2"
          />
          <path
            d="M16.5 6.2c-2.8 3.6-2.8 8 0 11.6"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeDasharray="2 2.2"
          />
        </svg>
      </div>
      <div className="leading-none">
        <span className="font-display text-[17px] font-bold tracking-tight text-[#F5F7FA]">
          KRIKBUZZ <span className="text-[#C7F464]">LIVE</span>
        </span>
        <span className="mt-0.5 block text-[9px] font-semibold tracking-[0.18em] text-[#98A2B3] uppercase">
          AI Match Centre
        </span>
      </div>
    </Link>
  );
}

export function TopNav() {
  const { user, profile, loading, signOut } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    toast.success('Signed out safely');
    navigate('/', { replace: true });
  };

  const displayHandle = profile?.username || user?.email?.split('@')[0] || 'fan';
  const initials = displayHandle.slice(0, 2).toUpperCase();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  return (
    <header
      className={`sticky top-0 z-40 transition-colors duration-200 ${
        scrolled
          ? 'border-b border-white/[0.08] bg-[#080B12]/92 backdrop-blur-xl'
          : 'border-b border-transparent bg-[#080B12]/65 backdrop-blur-md'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <BrandLogo />

        <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-white/[0.08] text-[#F5F7FA]'
                      : 'text-[#98A2B3] hover:bg-white/[0.04] hover:text-[#F5F7FA]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {item.liveDot ? (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-[#FF5C68] animate-live-pulse"
                        aria-hidden="true"
                      />
                    ) : null}
                    {Icon ? <Icon className="h-3.5 w-3.5 text-[#C7F464]" /> : null}
                    <span>{item.label}</span>
                    {isActive ? (
                      <span className="absolute inset-x-3 -bottom-[17px] h-[2px] rounded-full bg-[#C7F464]" />
                    ) : null}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {loading ? (
            <div className="hidden h-9 w-24 animate-pulse rounded-xl bg-white/[0.06] sm:block" />
          ) : user ? (
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                to="/profile"
                className="inline-flex items-center gap-2 rounded-xl border border-[#C7F464]/30 bg-[#101622] px-2.5 py-1.5 text-xs font-semibold text-[#F5F7FA] transition-colors hover:border-[#C7F464]/60 hover:bg-[#151D2B]"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#C7F464] text-[10px] font-bold text-[#080B12]">
                  {initials}
                </span>
                <span>@{displayHandle}</span>
              </Link>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                aria-label="Sign out"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-[#101622] px-3 text-xs font-medium text-[#98A2B3] transition-colors hover:border-white/20 hover:text-[#F5F7FA]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            </div>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link
                to="/login"
                className="inline-flex items-center rounded-xl border border-white/10 bg-[#101622] px-3.5 py-2 text-xs font-semibold text-[#F5F7FA] transition-colors hover:border-white/20 hover:bg-[#151D2B]"
              >
                Sign in
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center rounded-xl bg-[#C7F464] px-3.5 py-2 text-xs font-semibold text-[#080B12] transition-colors hover:bg-[#d4fa7d]"
              >
                Register
              </Link>
            </div>
          )}

          <button
            type="button"
            onClick={() => setDrawerOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#101622] text-[#F5F7FA] lg:hidden"
            aria-label={drawerOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={drawerOpen}
          >
            {drawerOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile slide-down drawer for full link access */}
      {drawerOpen ? (
        <div className="border-t border-white/[0.08] bg-[#0B101A] px-4 py-4 lg:hidden animate-fade-up">
          <div className="grid gap-1">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#C7F464]/12 text-[#C7F464]'
                      : 'text-[#F5F7FA]/85 hover:bg-white/[0.05]'
                  }`
                }
              >
                <span className="flex items-center gap-2.5">
                  {item.liveDot ? (
                    <Radio className="h-4 w-4 text-[#FF5C68]" />
                  ) : item.to === '/predictions' ? (
                    <TrendingUp className="h-4 w-4 text-[#98A2B3]" />
                  ) : item.to === '/leaderboard' ? (
                    <Trophy className="h-4 w-4 text-[#98A2B3]" />
                  ) : item.icon ? (
                    <Sparkles className="h-4 w-4 text-[#C7F464]" />
                  ) : null}
                  {item.label}
                </span>
                {item.liveDot ? <Badge variant="live" pulseDot>Live</Badge> : null}
              </NavLink>
            ))}
          </div>

          <div className="mt-4 flex items-center gap-2 border-t border-white/[0.08] pt-4">
            {user ? (
              <>
                <Link
                  to="/profile"
                  className="flex-1 rounded-xl bg-[#C7F464] px-4 py-2.5 text-center text-sm font-semibold text-[#080B12]"
                >
                  @{displayHandle}
                </Link>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="flex-1 rounded-xl border border-white/12 bg-[#151D2B] px-4 py-2.5 text-center text-sm font-medium text-[#F5F7FA]"
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="flex-1 rounded-xl bg-[#C7F464] px-4 py-2.5 text-center text-sm font-semibold text-[#080B12]"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="flex-1 rounded-xl border border-white/12 bg-[#151D2B] px-4 py-2.5 text-center text-sm font-medium text-[#F5F7FA]"
                >
                  Create account
                </Link>
              </>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}
