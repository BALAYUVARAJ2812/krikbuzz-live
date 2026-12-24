import { Home, Radio, Sparkles, TrendingUp, Trophy } from 'lucide-react';
import { NavLink } from 'react-router-dom';

const MOBILE_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/matches/ind-vs-aus-3rd-t20i', label: 'Live', icon: Radio, live: true },
  { to: '/predictions', label: 'Predict', icon: TrendingUp },
  { to: '/leaderboard', label: 'Ranks', icon: Trophy },
  { to: '/assistant', label: 'Ask AI', icon: Sparkles },
];

export function MobileBottomNav() {
  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.08] bg-[#080B12]/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl lg:hidden"
    >
      <div className="mx-auto grid max-w-md grid-cols-5 gap-0.5">
        {MOBILE_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `relative flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium transition-colors ${
                  isActive ? 'text-[#C7F464]' : 'text-[#98A2B3] hover:text-[#F5F7FA]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {item.live ? (
                    <span
                      className="absolute top-1.5 right-[28%] h-1.5 w-1.5 rounded-full bg-[#FF5C68] animate-live-pulse"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span
                    className={`flex h-7 w-10 items-center justify-center rounded-lg transition-colors ${
                      isActive ? 'bg-[#C7F464]/14' : ''
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <span>{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
