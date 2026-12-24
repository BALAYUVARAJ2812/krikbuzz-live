export type MatchTabId = 'overview' | 'commentary' | 'scorecard' | 'stats' | 'predictions';

const TABS: Array<{ id: MatchTabId; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'commentary', label: 'Commentary' },
  { id: 'scorecard', label: 'Scorecard' },
  { id: 'stats', label: 'Statistics' },
  { id: 'predictions', label: 'Predictions' },
];

interface MatchTabsProps {
  activeTab: MatchTabId;
  onChange: (tab: MatchTabId) => void;
}

export function MatchTabs({ activeTab, onChange }: MatchTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Match centre sections"
      className="flex items-center gap-1 overflow-x-auto border-b border-white/[0.08] kb-scroll"
    >
      {TABS.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={`relative shrink-0 px-4 py-3 text-sm font-semibold transition-colors whitespace-nowrap ${
              isActive ? 'text-[#C7F464]' : 'text-[#98A2B3] hover:text-[#F5F7FA]'
            }`}
          >
            {tab.label}
            {isActive ? (
              <span className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-[#C7F464]" />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
