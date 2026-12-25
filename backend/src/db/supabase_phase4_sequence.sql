-- =============================================================================
-- Krikbuzz Live — Phase 4 Non-Destructive Sequence & Legality Migration
-- =============================================================================
-- Adds monotonic per-match delivery sequence numbers (`sequence_number`),
-- legality flag (`is_legal`), and `matches.last_sequence` for concurrency-safe,
-- gap-free numbering and WebSocket missed-delivery replay.
--
-- Does NOT drop any tables or delete existing data.
-- =============================================================================

-- 1. Track monotonic sequence counter directly on `matches` (locked via FOR UPDATE)
ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS last_sequence BIGINT NOT NULL DEFAULT 0;

-- 2. Add `sequence_number` and `is_legal` to `balls`
ALTER TABLE public.balls
  ADD COLUMN IF NOT EXISTS sequence_number BIGINT;

ALTER TABLE public.balls
  ADD COLUMN IF NOT EXISTS is_legal BOOLEAN NOT NULL DEFAULT TRUE;

-- 3. Backfill any existing rows safely in chronological order (no-op if empty)
WITH numbered AS (
  SELECT
    id,
    match_id,
    ROW_NUMBER() OVER (
      PARTITION BY match_id
      ORDER BY innings ASC, over_number ASC, ball_number ASC, created_at ASC, id ASC
    ) AS seq
  FROM public.balls
  WHERE sequence_number IS NULL
)
UPDATE public.balls b
SET sequence_number = n.seq
FROM numbered n
WHERE b.id = n.id;

-- Backfill `is_legal` for existing wide/no_ball rows
UPDATE public.balls
SET is_legal = FALSE
WHERE extra_type IN ('wide', 'no_ball') AND is_legal = TRUE;

-- Sync `matches.last_sequence` with max committed sequence
UPDATE public.matches m
SET last_sequence = COALESCE(sub.max_seq, 0)
FROM (
  SELECT match_id, MAX(sequence_number) AS max_seq
  FROM public.balls
  GROUP BY match_id
) sub
WHERE m.id = sub.match_id AND m.last_sequence < sub.max_seq;

-- Enforce NOT NULL now that existing rows are backfilled
ALTER TABLE public.balls
  ALTER COLUMN sequence_number SET NOT NULL;

-- 4. Drop restrictive (match_id, innings, over_number, ball_number) UNIQUE constraint
--    because illegal deliveries (wides & no-balls) legitimately share the same ball slot.
ALTER TABLE public.balls
  DROP CONSTRAINT IF EXISTS balls_match_id_innings_over_number_ball_number_key;

-- 5. Enforce unique, increasing sequence number per match & fast replay index
CREATE UNIQUE INDEX IF NOT EXISTS idx_balls_match_sequence_unique
  ON public.balls (match_id, sequence_number);

CREATE INDEX IF NOT EXISTS idx_balls_match_replay
  ON public.balls (match_id, sequence_number ASC);
