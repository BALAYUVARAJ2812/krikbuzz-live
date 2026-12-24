import { CheckCircle2, Clock } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

interface PollOption {
  id: string;
  label: string;
  votes: number;
}

interface PredictionPollCardProps {
  prompt: string;
  closesIn: string;
  options: PollOption[];
}

export function PredictionPollCard({ prompt, closesIn, options }: PredictionPollCardProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const totalVotes =
    options.reduce((sum, opt) => sum + opt.votes, 0) + (selectedId ? 1 : 0);

  const handleVote = (optionId: string, label: string) => {
    setSelectedId(optionId);
    toast.success(`Demo pick saved: "${label}"`, {
      description: 'Votes are local-only until Phase 3 backend integration.',
    });
  };

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#101622] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#FBBF24]">
          <Clock className="h-3 w-3" />
          {closesIn}
        </span>
        <span className="text-[11px] text-[#667085] tabular-nums">{totalVotes.toLocaleString()} demo votes</span>
      </div>

      <h4 className="mt-2 font-display text-base font-semibold text-[#F5F7FA]">{prompt}</h4>

      <div className="mt-4 space-y-2.5">
        {options.map((opt) => {
          const votes = opt.votes + (selectedId === opt.id ? 1 : 0);
          const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
          const isSelected = selectedId === opt.id;

          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleVote(opt.id, opt.label)}
              className={`relative w-full overflow-hidden rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                isSelected
                  ? 'border-[#C7F464]/50 bg-[#C7F464]/[0.08]'
                  : 'border-white/[0.08] bg-[#151D2B]/60 hover:border-white/20'
              }`}
            >
              {selectedId ? (
                <span
                  className="pointer-events-none absolute inset-y-0 left-0 bg-[#C7F464]/12 transition-all duration-500"
                  style={{ width: `${pct}%` }}
                  aria-hidden="true"
                />
              ) : null}

              <div className="relative flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-sm font-medium text-[#F5F7FA]">
                  {isSelected ? <CheckCircle2 className="h-4 w-4 text-[#C7F464]" /> : null}
                  {opt.label}
                </span>
                {selectedId ? (
                  <span className="font-score text-lg font-bold text-[#C7F464] tabular-nums">
                    {pct}%
                  </span>
                ) : (
                  <span className="text-[11px] text-[#98A2B3]">Pick</span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
