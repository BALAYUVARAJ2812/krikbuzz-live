import { CheckCircle2, Lock, Sparkles, Target, Trophy } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { authorizedFetch, connectMatchSocket } from '../../lib/realtime';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

interface OverPredictionRow {
  id: string;
  innings: number;
  over_number: number | null;
  predicted_runs: number | null;
  predicted_wicket: boolean;
  actual_runs: number | null;
  actual_wickets: number | null;
  status: 'pending' | 'locked' | 'scored';
  is_correct: boolean | null;
  points_awarded: number;
}

interface PredictionStateResponse {
  matchId: string;
  matchStatus: string;
  currentInnings: number;
  currentOverIndex: number;
  nextOpenOver: number;
  lockedOvers: Array<{ innings: number; overNumber: number }>;
  predictions: OverPredictionRow[];
}

const RUN_PRESETS = [4, 6, 8, 10, 12, 16];

export function OverPredictionsPanel({ matchSlug = 'demo' }: { matchSlug?: string }) {
  const { user } = useAuth();
  const [state, setState] = useState<PredictionStateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [backendUnavailable, setBackendUnavailable] = useState<string | null>(null);
  const [predictedRuns, setPredictedRuns] = useState(8);
  const [predictedWicket, setPredictedWicket] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadState = useCallback(async () => {
    try {
      const res = await authorizedFetch(`/api/v1/matches/${matchSlug}/predictions/state`);
      if (res.status === 503) {
        const body = (await res.json()) as { error?: { message?: string } };
        setBackendUnavailable(
          body.error?.message || 'PostgreSQL is not configured yet; live predictions paused.',
        );
        setState(null);
        return;
      }
      if (!res.ok) {
        setBackendUnavailable(`Unable to load predictions (HTTP ${res.status}).`);
        return;
      }
      const data = (await res.json()) as PredictionStateResponse;
      setBackendUnavailable(null);
      setState(data);
    } catch {
      setBackendUnavailable('Backend API unreachable right now.');
    } finally {
      setLoading(false);
    }
  }, [matchSlug]);

  useEffect(() => {
    void loadState();
  }, [loadState, user?.id]);

  useEffect(() => {
    return connectMatchSocket({
      matchSlug,
      onEvent: (event) => {
        if (
          event.type === 'prediction:locked' ||
          event.type === 'prediction:scored' ||
          event.type === 'score:update' ||
          event.type === 'match:status'
        ) {
          void loadState();
        }
      },
    });
  }, [matchSlug, loadState]);

  const targetInnings = state?.currentInnings ?? 1;
  const targetOver = state?.nextOpenOver ?? 0;

  const isTargetLocked = Boolean(
    state?.lockedOvers.some(
      (o) => o.innings === targetInnings && o.overNumber === targetOver,
    ),
  );

  const existingForTarget = state?.predictions.find(
    (p) => p.innings === targetInnings && p.over_number === targetOver,
  );

  const handleSubmit = async () => {
    if (!user) {
      toast.info('Sign in required', {
        description: 'Only authenticated fans can submit persisted over predictions.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await authorizedFetch(`/api/v1/matches/${matchSlug}/predictions/over`, {
        method: 'POST',
        body: JSON.stringify({
          innings: targetInnings,
          overNumber: targetOver,
          predictedRuns,
          predictedWicket,
        }),
      });

      const body = (await res.json()) as {
        error?: { message?: string };
        prediction?: OverPredictionRow;
      };

      if (!res.ok) {
        toast.error(body.error?.message || 'Could not submit prediction.');
        void loadState();
        return;
      }

      toast.success(`Prediction locked in for Over ${targetOver + 1}!`);
      void loadState();
    } catch {
      toast.error('Network error while submitting prediction.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#101622] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-[#C7F464]" />
            <h3 className="font-display text-base font-semibold text-[#F5F7FA]">
              Over-by-Over Prediction
            </h3>
          </div>
          <p className="mt-1 text-xs text-[#98A2B3]">
            Locks automatically on the first legal delivery · Exact runs +100 pts, ±1 +60 pts, ±2
            +35 pts, wicket call +40 pts.
          </p>
        </div>

        {backendUnavailable ? (
          <Badge variant="amber">DB Not Configured</Badge>
        ) : isTargetLocked ? (
          <Badge variant="danger">
            <Lock className="h-3 w-3" /> Locked
          </Badge>
        ) : (
          <Badge variant="green" pulseDot>
            Open · Ov {targetOver + 1}
          </Badge>
        )}
      </div>

      {loading ? (
        <div className="mt-4 h-28 animate-pulse rounded-xl bg-white/[0.05]" />
      ) : backendUnavailable ? (
        <div className="mt-4 rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/[0.08] px-4 py-3 text-xs leading-relaxed text-[#FCD34D]">
          {backendUnavailable} Apply <code>supabase_phase5_predictions.sql</code> and configure{' '}
          <code>backend/.env</code> to enable live persisted predictions and automatic scoring.
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          {/* Prediction Input Card */}
          <div className="rounded-xl border border-white/[0.08] bg-[#0B101A]/80 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[#F5F7FA]">
                Innings {targetInnings} · Over {targetOver + 1}
              </p>
              {existingForTarget ? (
                <Badge
                  variant={
                    existingForTarget.status === 'scored'
                      ? 'lime'
                      : existingForTarget.status === 'locked'
                        ? 'danger'
                        : 'green'
                  }
                >
                  {existingForTarget.status}
                </Badge>
              ) : null}
            </div>

            {existingForTarget ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#C7F464]/25 bg-[#C7F464]/[0.06] px-3.5 py-2.5 text-sm">
                <span className="inline-flex items-center gap-2 text-[#F5F7FA]">
                  <CheckCircle2 className="h-4 w-4 text-[#C7F464]" />
                  Your pick: <strong>{existingForTarget.predicted_runs} runs</strong>
                  {existingForTarget.predicted_wicket ? ' + Wicket' : ' (no wicket)'}
                </span>
                {existingForTarget.status === 'scored' ? (
                  <span className="font-score text-lg font-bold text-[#C7F464]">
                    +{existingForTarget.points_awarded} pts
                  </span>
                ) : (
                  <span className="text-xs text-[#98A2B3]">
                    {existingForTarget.status === 'locked' ? 'Awaiting over result' : 'Submitted'}
                  </span>
                )}
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div>
                  <label className="block text-[11px] font-semibold tracking-wider text-[#98A2B3] uppercase">
                    Predicted Runs
                  </label>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {RUN_PRESETS.map((runs) => (
                      <button
                        key={runs}
                        type="button"
                        onClick={() => setPredictedRuns(runs)}
                        disabled={isTargetLocked}
                        className={`h-9 min-w-11 rounded-lg border px-2.5 font-score text-base font-bold transition-colors ${
                          predictedRuns === runs
                            ? 'border-[#C7F464]/60 bg-[#C7F464] text-[#080B12]'
                            : 'border-white/10 bg-[#101622] text-[#F5F7FA] hover:border-white/25'
                        }`}
                      >
                        {runs}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={predictedRuns}
                      onChange={(e) =>
                        setPredictedRuns(Math.min(60, Math.max(0, Number(e.target.value) || 0)))
                      }
                      aria-label="Custom predicted runs"
                      className="h-9 w-20 rounded-lg border border-white/10 bg-[#101622] px-2.5 text-center font-score text-base font-bold text-[#F5F7FA] focus:border-[#C7F464]/50 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setPredictedWicket((prev) => !prev)}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      predictedWicket
                        ? 'border-[#FF5C68]/50 bg-[#FF5C68]/15 text-[#FF7A84]'
                        : 'border-white/10 bg-[#101622] text-[#98A2B3] hover:text-[#F5F7FA]'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {predictedWicket ? 'Wicket Expected: YES' : 'Wicket Expected: NO'}
                  </button>

                  {user ? (
                    <Button
                      size="sm"
                      onClick={() => void handleSubmit()}
                      disabled={submitting || isTargetLocked}
                    >
                      {submitting
                        ? 'Submitting...'
                        : isTargetLocked
                          ? 'Over Locked'
                          : `Submit Over ${targetOver + 1} Pick`}
                    </Button>
                  ) : (
                    <Link
                      to="/login"
                      className="inline-flex h-8 items-center rounded-lg bg-[#C7F464] px-3 text-xs font-semibold text-[#080B12] hover:bg-[#d4fa7d]"
                    >
                      Sign in to Predict
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Submitted Predictions & Scored History */}
          {state && state.predictions.length > 0 ? (
            <div className="space-y-2">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[#98A2B3] uppercase">
                <Trophy className="h-3.5 w-3.5 text-[#C7F464]" /> Your Recent Picks
              </h4>
              <div className="divide-y divide-white/[0.07] rounded-xl border border-white/[0.07] bg-[#0B101A]/60">
                {state.predictions.slice(0, 6).map((pred) => (
                  <div
                    key={pred.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-score text-sm font-bold text-[#F5F7FA]">
                        I{pred.innings}·Ov{(pred.over_number ?? 0) + 1}
                      </span>
                      <span className="text-[#CBD5E1]">
                        Pick: {pred.predicted_runs}r{pred.predicted_wicket ? ' + W' : ''}
                      </span>
                      {pred.status === 'scored' ? (
                        <span className="text-[#98A2B3]">
                          Actual: {pred.actual_runs}r / {pred.actual_wickets}w
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          pred.status === 'scored'
                            ? pred.is_correct
                              ? 'green'
                              : 'neutral'
                            : pred.status === 'locked'
                              ? 'danger'
                              : 'amber'
                        }
                      >
                        {pred.status}
                      </Badge>
                      {pred.status === 'scored' ? (
                        <span className="font-score text-base font-bold text-[#C7F464]">
                          +{pred.points_awarded}
                        </span>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
