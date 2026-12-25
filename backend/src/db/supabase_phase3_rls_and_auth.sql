-- =============================================================================
-- Krikbuzz Live — Phase 3 Non-Destructive Profiles, RBAC & RLS Migration
-- =============================================================================
-- Roles: strictly 'fan' (default for every signup) and 'admin' (trusted DB/admin only).
-- Safe to review & run in Supabase SQL Editor — does NOT drop existing tables.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Profiles table (linked 1:1 with Supabase Auth `auth.users`)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'fan' CHECK (role IN ('fan', 'admin')),
  points INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_points_desc ON public.profiles (points DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_username_lower ON public.profiles (LOWER(username));

-- 2. Recommended missing indexes on existing tables (non-destructive)
CREATE INDEX IF NOT EXISTS idx_matches_status_started ON public.matches (status, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_balls_match_created ON public.balls (match_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_messages_user_id ON public.chat_messages (user_id);

-- 3. Helper: check whether the current authenticated user is an admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- 4. Auto-create profile on Supabase Auth signup (ALWAYS forces role = 'fan')
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  raw_username TEXT;
  clean_username TEXT;
  safe_display TEXT;
BEGIN
  raw_username := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'username'), ''),
    SPLIT_PART(NEW.email, '@', 1),
    'fan'
  );

  clean_username := LOWER(REGEXP_REPLACE(raw_username, '[^a-zA-Z0-9_]', '', 'g'));
  IF char_length(clean_username) < 3 THEN
    clean_username := 'fan_' || SUBSTRING(REPLACE(NEW.id::text, '-', ''), 1, 8);
  END IF;
  clean_username := LEFT(clean_username, 24);

  IF EXISTS (SELECT 1 FROM public.profiles WHERE LOWER(username) = LOWER(clean_username)) THEN
    clean_username := LEFT(clean_username, 18) || '_' || SUBSTRING(REPLACE(NEW.id::text, '-', ''), 1, 5);
  END IF;

  safe_display := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'display_name'), ''),
    clean_username
  );

  -- NEVER trust raw_user_meta_data->>'role'
  INSERT INTO public.profiles (id, username, display_name, role, points)
  VALUES (NEW.id, clean_username, safe_display, 'fan', 0)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 5. Prevent users from escalating their own role or modifying points
CREATE OR REPLACE FUNCTION public.prevent_profile_privileged_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF COALESCE(auth.role(), current_setting('request.jwt.claim.role', true), '') = 'authenticated' THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Users are not allowed to modify their own role.';
    END IF;
    IF NEW.points IS DISTINCT FROM OLD.points THEN
      RAISE EXCEPTION 'Points can only be updated by the server.';
    END IF;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_profile_privileged_changes ON public.profiles;
CREATE TRIGGER trg_prevent_profile_privileged_changes
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_privileged_changes();

-- 6. Enable Row Level Security (RLS) on all application tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.balls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.predictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- PROFILES: public read (no email column), self-update (role/points protected by trigger)
DROP POLICY IF EXISTS "profiles_select_public" ON public.profiles;
CREATE POLICY "profiles_select_public"
  ON public.profiles FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- MATCHES: public read; admin (or backend service_role) writes only
DROP POLICY IF EXISTS "matches_select_public" ON public.matches;
CREATE POLICY "matches_select_public"
  ON public.matches FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "matches_admin_write" ON public.matches;
CREATE POLICY "matches_admin_write"
  ON public.matches FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- BALLS: public read; admin (or backend service_role) writes only
DROP POLICY IF EXISTS "balls_select_public" ON public.balls;
CREATE POLICY "balls_select_public"
  ON public.balls FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "balls_admin_write" ON public.balls;
CREATE POLICY "balls_admin_write"
  ON public.balls FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- PREDICTIONS: fans read & insert only their own pending rows; no fan UPDATE/DELETE
DROP POLICY IF EXISTS "predictions_select_own" ON public.predictions;
CREATE POLICY "predictions_select_own"
  ON public.predictions FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "predictions_insert_own" ON public.predictions;
CREATE POLICY "predictions_insert_own"
  ON public.predictions FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id AND outcome = 'pending' AND points_awarded = 0);

-- CHAT_MESSAGES: public read; authenticated insert as self; ONLY admins can delete (moderation)
DROP POLICY IF EXISTS "chat_messages_select_public" ON public.chat_messages;
CREATE POLICY "chat_messages_select_public"
  ON public.chat_messages FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "chat_messages_insert_authenticated" ON public.chat_messages;
CREATE POLICY "chat_messages_insert_authenticated"
  ON public.chat_messages FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id AND char_length(TRIM(body)) BETWEEN 1 AND 500);

DROP POLICY IF EXISTS "chat_messages_delete_admin" ON public.chat_messages;
CREATE POLICY "chat_messages_delete_admin"
  ON public.chat_messages FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- =============================================================================
-- TRUSTED ADMIN PROMOTION (Run manually ONLY in Supabase SQL Editor)
-- Replace email below with the trusted admin account email:
--
-- UPDATE public.profiles
-- SET role = 'admin'
-- WHERE id = (SELECT id FROM auth.users WHERE email = 'admin@example.com');
-- =============================================================================
