import { Activity, MessageSquare, Sparkles, Trophy, TrendingUp } from 'lucide-react';
import type { ComponentType } from 'react';

export type NavSectionId = 'centre' | 'predictions' | 'leaderboard' | 'chat' | 'ai';

export interface NavItem {
  id: NavSectionId;
  label: string;
  shortLabel: string;
  icon: ComponentType<{ className?: string }>;
  available: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'centre', label: 'Match Centre', shortLabel: 'Centre', icon: Activity, available: true },
  {
    id: 'predictions',
    label: 'Predictions',
    shortLabel: 'Predict',
    icon: TrendingUp,
    available: false,
  },
  {
    id: 'leaderboard',
    label: 'Leaderboard',
    shortLabel: 'Ranks',
    icon: Trophy,
    available: false,
  },
  { id: 'chat', label: 'Fan Chat', shortLabel: 'Chat', icon: MessageSquare, available: false },
  { id: 'ai', label: 'Ask the Match', shortLabel: 'Ask AI', icon: Sparkles, available: false },
];

interface NavTabsProps {
  activeSection: NavSectionId;
  onSelect: (section: NavSectionId) => void;
  variant: 'desktop' | 'mobile';
}

export function NavTabs({ activeSection, onSelect, variant }: NavTabsProps) {
  if (variant === 'desktop') {
    return (
      <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-inset ring-emerald-500/30'
                  : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    );
  }

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-800/90 bg-[#070d14]/95 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5 gap-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`flex flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-[11px] font-medium transition-colors ${
                isActive ? 'bg-emerald-500/15 text-emerald-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate">{item.shortLabel}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
