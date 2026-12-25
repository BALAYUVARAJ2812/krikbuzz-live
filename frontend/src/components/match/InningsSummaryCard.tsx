import { Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { authorizedFetch, connectMatchSocket } from '../../lib/realtime';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

interface Highlight {
  title: string;
  detail: string;
}

interface SummaryRecord {
  id: string;
  innings: number;
  highlights: Highlight[];
  model_name: string;
}

export function InningsSummaryCard({
  matchId = 'demo',
  innings = 1,
}: {
  matchId?: string;
  innings?: number;
}) {
  const [summary, setSummary] = useState<SummaryRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    try {
      const res = await authorizedFetch(`/api/ai/summary/${matchId}/${innings}`);
      if (!res.ok) return;
      const body = (await res.json()) as { summary: SummaryRecord | null };
      setSummary(body.summary);
    } catch {
      // Ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, [matchId, innings]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    return connectMatchSocket({
      matchSlug: matchId,
      onEvent: (event) => {
        if (event.type === 'innings:summary') {
          const rec = event.data as SummaryRecord;
          if (rec && rec.innings === innings) {
            setSummary(rec);
          }
        }
      },
    });
  }, [matchId, innings]);

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await authorizedFetch(`/api/ai/summary/${matchId}/${innings}`, {
        method: 'POST',
      });
      const body = (await res.json()) as {
        summary?: SummaryRecord;
        error?: { message?: string };
      };
      if (!res.ok || !body.summary) {
        setError(body.error?.message || 'Unable to generate summary yet.');
        return;
      }
      setSummary(body.summary);
    } catch {
      setError('Network error while generating innings summary.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-[#101622] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-3.5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#C7F464]" />
          <h3 className="font-display text-sm font-semibold tracking-wide text-[#F5F7FA] uppercase">
            Innings {innings} Summary · 3 Highlights
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="green">Gemini Grounded</Badge>
          {!summary ? (
            <Button size="sm" variant="secondary" onClick={() => void handleGenerate()} disabled={generating}>
              {generating ? 'Summarizing...' : 'Generate Summary'}
            </Button>
          ) : null}
        </div>
      </div>

      {error ? (
        <p className="mt-3 text-xs text-[#FF7A84]">{error}</p>
      ) : null}

      {loading ? (
        <div className="mt-4 h-24 animate-pulse rounded-xl bg-white/[0.05]" />
      ) : summary && summary.highlights?.length ? (
        <ol className="mt-4 grid gap-3 sm:grid-cols-3">
          {summary.highlights.slice(0, 3).map((item, idx) => (
            <li
              key={idx}
              className="rounded-xl border border-white/[0.07] bg-[#0B101A]/80 p-3.5"
            >
              <span className="font-score text-xs font-bold tracking-wider text-[#C7F464] uppercase">
                0{idx + 1} · {item.title}
              </span>
              <p className="mt-1.5 text-xs leading-relaxed text-[#CBD5E1]">{item.detail}</p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 text-xs text-[#98A2B3]">
          Innings summary generates automatically when an innings concludes, or click Generate Summary once deliveries are recorded.
        </p>
      )}
    </section>
  );
}
