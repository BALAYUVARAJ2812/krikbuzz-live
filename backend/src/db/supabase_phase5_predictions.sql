-- =============================================================================
-- Krikbuzz Live — Phase 5 Non-Destructive Over Predictions Migration
-- =============================================================================
-- Extends the existing `public.predictions` table (no duplicate tables created):
--   - Supports per-over predictions (match_id, user_id, innings, over_number)
--   - Tracks predicted runs/wicket, actual result, points, and status lifecycle
--   - Enforces one prediction per user per match + innings + over
--   - Locks client-side UPDATE/DELETE via RLS (locking/scoring are server-only)
-- =============================================================================

-- 1. Add over-level prediction columns safely
ALTER TABLE public.predictions
  ADD COLUMN IF NOT EXISTS innings SMALLINT NOT NULL DEFAULT 1 CHECK (innings BETWEEN 1 AND 4);

ALTER TABLE public.predictions
  ADD COLUMN IF NOT EXISTS over_number SMALLINT CHECK (over_number >= 0);

ALTER TABLE public.predictions
  ADD COLUMN IF NOT EXISTS predicted_runs SMALLINT CHECK (predicted_runs >= 0 AND predicted_runs <= 60);

ALTER TABLE public.predictions
  ADD COLUMN IF NOT EXISTS predicted_wicket BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.predictions
  ADD COLUMN IF NOT EXISTS actual_runs SMALLINT CHECK (actual_runs >= 0);

ALTER TABLE public.predictions
  ADD COLUMN IF NOT EXISTS actual_wickets SMALLINT CHECK (actual_wickets >= 0);

ALTER TABLE public.predictions
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'locked', 'scored'));

ALTER TABLE public.predictions
  ADD COLUMN IF NOT EXISTS is_correct BOOLEAN;

ALTER TABLE public.predictions
  ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ;

ALTER TABLE public.predictions
  ADD COLUMN IF NOT EXISTS scored_at TIMESTAMPTZ;

-- 2. Unique constraint preventing duplicate over predictions per user/match/innings/over
CREATE UNIQUE INDEX IF NOT EXISTS idx_predictions_unique_user_over
  ON public.predictions (match_id, user_id, innings, over_number)
  WHERE over_number IS NOT NULL;

-- 3. Performance indexes for locking, scoring, and live leaderboards
CREATE INDEX IF NOT EXISTS idx_predictions_over_lifecycle
  ON public.predictions (match_id, innings, over_number, status);

CREATE INDEX IF NOT EXISTS idx_predictions_user_status
  ON public.predictions (user_id, status);

CREATE INDEX IF NOT EXISTS idx_predictions_match_points
  ON public.predictions (match_id, points_awarded DESC);

-- 4. Tighten RLS policies: fans may read own rows & insert pending rows ONLY.
--    Locking, scoring, and point updates are strictly server-controlled.
ALTER TABLE public.predictions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "predictions_select_own" ON public.predictions;
CREATE POLICY "predictions_select_own"
  ON public.predictions FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "predictions_insert_own" ON public.predictions;
CREATE POLICY "predictions_insert_own"
  ON public.predictions FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'pending'
    AND outcome = 'pending'
    AND points_awarded = 0
    AND actual_runs IS NULL
    AND scored_at IS NULL
  );

-- No authenticated UPDATE/DELETE policies -> locked & scored rows cannot be altered by fans.
