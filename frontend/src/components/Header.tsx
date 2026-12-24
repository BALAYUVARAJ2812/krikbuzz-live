import { frontendEnv } from '../config/env';
import { NavTabs, type NavSectionId } from './NavTabs';

interface HeaderProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
}

function CricketMark() {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="h-7 w-7 shrink-0"
    >
      <circle cx="16" cy="16" r="14" className="fill-emerald-500/20 stroke-emerald-400" strokeWidth="2" />
      <path
        d="M9.5 6.5C13.5 11.5 13.5 20.5 9.5 25.5"
        className="stroke-emerald-300"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeDasharray="2.5 2.5"
      />
      <path
        d="M22.5 6.5C18.5 11.5 18.5 20.5 22.5 25.5"
        className="stroke-amber-400"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeDasharray="2.5 2.5"
      />
    </svg>
  );
}

export function Header({ activeSection, onSelectSection }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#070d14]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <button
          type="button"
          onClick={() => onSelectSection('centre')}
          className="flex items-center gap-2.5 text-left focus:outline-none"
        >
          <CricketMark />
          <div className="leading-none">
            <span className="block font-display text-lg font-bold tracking-tight text-white">
              {frontendEnv.appName}
            </span>
            <span className="mt-0.5 block text-[10px] font-medium tracking-[0.16em] text-emerald-400 uppercase">
              AI Match Centre
            </span>
          </div>
        </button>

        <NavTabs activeSection={activeSection} onSelect={onSelectSection} variant="desktop" />

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Phase 1
          </span>
        </div>
      </div>
    </header>
  );
}
