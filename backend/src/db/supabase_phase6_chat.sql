-- =============================================================================
-- Krikbuzz Live — Phase 6 Non-Destructive Fan Chat & Rate Limit Migration
-- =============================================================================
-- 1. Adds `moderation_status` to `public.chat_messages` (default 'approved').
-- 2. Adds `public.chat_rate_limits` for concurrency-safe, multi-instance
--    rolling 10-second rate limiting per authenticated user_id.
-- 3. Ensures RLS and grants protect chat_messages cleanly.
-- =============================================================================

ALTER TABLE public.chat_messages
  ADD COLUMN IF NOT EXISTS moderation_status TEXT NOT NULL DEFAULT 'approved'
    CHECK (moderation_status IN ('approved', 'blocked'));

CREATE INDEX IF NOT EXISTS idx_chat_messages_match_approved_time
  ON public.chat_messages (match_id, created_at DESC)
  WHERE moderation_status = 'approved';

-- Rolling 10-second per-user rate limit log (replaces in-memory-only limiters)
CREATE TABLE IF NOT EXISTS public.chat_rate_limits (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_rate_limits_user_time
  ON public.chat_rate_limits (user_id, created_at DESC);

ALTER TABLE public.chat_rate_limits ENABLE ROW LEVEL SECURITY;
-- No public/authenticated policies on chat_rate_limits: managed exclusively by backend service/pool.

-- Restrict direct browser SELECT on chat_messages to authenticated users + approved rows
DROP POLICY IF EXISTS "chat_messages_select_public" ON public.chat_messages;
DROP POLICY IF EXISTS "chat_messages_select_authenticated" ON public.chat_messages;
CREATE POLICY "chat_messages_select_authenticated"
  ON public.chat_messages FOR SELECT
  TO authenticated
  USING (moderation_status = 'approved');
