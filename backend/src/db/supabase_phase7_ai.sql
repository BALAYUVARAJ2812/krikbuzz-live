-- =============================================================================
-- Krikbuzz Live — Phase 7 Non-Destructive AI Cricket Intelligence Migration
-- =============================================================================
-- Tables:
--   1. `public.ball_commentary` (1:1 with `public.balls`, unique per ball & sequence)
--   2. `public.innings_summaries` (1:1 per match + innings, stores 3 grounded highlights)
--   3. `public.match_qa_history` (Ask the Match Q&A log scoped by match)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.ball_commentary (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  ball_id UUID NOT NULL REFERENCES public.balls(id) ON DELETE CASCADE,
  sequence_number BIGINT NOT NULL,
  commentary_text TEXT NOT NULL,
  model_name TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (ball_id),
  UNIQUE (match_id, sequence_number)
);

CREATE INDEX IF NOT EXISTS idx_ball_commentary_match_seq
  ON public.ball_commentary (match_id, sequence_number DESC);

CREATE TABLE IF NOT EXISTS public.innings_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  innings SMALLINT NOT NULL CHECK (innings BETWEEN 1 AND 4),
  highlights JSONB NOT NULL,
  model_name TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (match_id, innings)
);

CREATE INDEX IF NOT EXISTS idx_innings_summaries_match
  ON public.innings_summaries (match_id, innings);

CREATE TABLE IF NOT EXISTS public.match_qa_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  question TEXT NOT NULL CHECK (char_length(question) BETWEEN 1 AND 500),
  answer TEXT NOT NULL,
  refused BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_match_qa_history_match_time
  ON public.match_qa_history (match_id, created_at DESC);

-- RLS Policies
ALTER TABLE public.ball_commentary ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.innings_summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_qa_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ball_commentary_select_public" ON public.ball_commentary;
CREATE POLICY "ball_commentary_select_public"
  ON public.ball_commentary FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "innings_summaries_select_public" ON public.innings_summaries;
CREATE POLICY "innings_summaries_select_public"
  ON public.innings_summaries FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "match_qa_select_own" ON public.match_qa_history;
CREATE POLICY "match_qa_select_own"
  ON public.match_qa_history FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());
