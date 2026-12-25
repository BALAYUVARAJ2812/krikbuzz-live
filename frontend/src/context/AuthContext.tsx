import type { Session, User } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { buildApiUrl } from '../lib/api';
import { getSupabaseClient, isFrontendSupabaseConfigured } from '../lib/supabase';

export interface UserProfile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role: 'fan' | 'admin';
  points: number;
  created_at: string;
  updated_at: string;
}

export interface AuthActionResult {
  ok: boolean;
  error?: string;
}

interface AuthApiPayload {
  success?: boolean;
  profile?: UserProfile | null;
  session?: {
    access_token: string;
    refresh_token: string;
  };
  error?: {
    code?: string;
    message?: string;
  };
}

interface AuthContextValue {
  configured: boolean;
  loading: boolean;
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  signUp: (params: { username: string; email: string; password: string }) => Promise<AuthActionResult>;
  signIn: (params: { email: string; password: string }) => Promise<AuthActionResult>;
  signOut: () => Promise<AuthActionResult>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,24}$/;

export function AuthProvider({ children }: { children: ReactNode }) {
  const configured = isFrontendSupabaseConfigured();
  const [loading, setLoading] = useState(configured);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const fetchProfile = useCallback(async (userId: string): Promise<UserProfile | null> => {
    const supabase = getSupabaseClient();
    if (!supabase) return null;

    const { data, error } = await supabase
      .from('profiles')
      .select('id, username, display_name, avatar_url, role, points, created_at, updated_at')
      .eq('id', userId)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    return data as UserProfile;
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!session?.user?.id) {
      setProfile(null);
      return;
    }
    const nextProfile = await fetchProfile(session.user.id);
    setProfile(nextProfile);
  }, [fetchProfile, session?.user?.id]);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    const initialize = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!mounted) return;

        if (data.session?.user?.id) {
          // Verify token is still valid server-side on startup
          const { data: userCheck, error: userErr } = await supabase.auth.getUser();
          if (!mounted) return;

          if (userErr || !userCheck.user) {
            await supabase.auth.signOut();
            if (!mounted) return;
            setSession(null);
            setProfile(null);
          } else {
            setSession(data.session);
            const fetched = await fetchProfile(data.session.user.id);
            if (mounted) setProfile(fetched);
          }
        } else {
          setSession(null);
          setProfile(null);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    void initialize();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession?.user?.id) {
        void fetchProfile(nextSession.user.id).then((fetched) => {
          if (mounted) setProfile(fetched);
        });
      } else {
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const signUp = useCallback(
    async ({
      username,
      email,
      password,
    }: {
      username: string;
      email: string;
      password: string;
    }): Promise<AuthActionResult> => {
      const cleanUsername = username.trim();
      const cleanEmail = email.trim().toLowerCase();

      if (!USERNAME_PATTERN.test(cleanUsername)) {
        return {
          ok: false,
          error: 'Username must be 3–24 characters using letters, numbers, or underscores only.',
        };
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return { ok: false, error: 'Please enter a valid email address.' };
      }
      if (password.length < 8) {
        return { ok: false, error: 'Password must be at least 8 characters.' };
      }

      const supabase = getSupabaseClient();
      if (!supabase) {
        return {
          ok: false,
          error: 'Supabase is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
        };
      }

      try {
        const res = await fetch(buildApiUrl('/api/v1/auth/signup'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: cleanUsername, email: cleanEmail, password }),
        });

        const payload = (await res.json().catch(() => ({}))) as AuthApiPayload;

        if (!res.ok || !payload.session) {
          return {
            ok: false,
            error: payload.error?.message || `Unable to create account (HTTP ${res.status}).`,
          };
        }

        const { data: sessionData, error: sessionErr } = await supabase.auth.setSession({
          access_token: payload.session.access_token,
          refresh_token: payload.session.refresh_token,
        });

        if (sessionErr || !sessionData.session) {
          return {
            ok: false,
            error: sessionErr?.message || 'Account created, but session initialization failed.',
          };
        }

        setSession(sessionData.session);
        setProfile(
          payload.profile ?? (await fetchProfile(sessionData.session.user.id)),
        );

        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error while creating account. Please try again.' };
      }
    },
    [fetchProfile],
  );

  const signIn = useCallback(
    async ({ email, password }: { email: string; password: string }): Promise<AuthActionResult> => {
      const cleanEmail = email.trim().toLowerCase();

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return { ok: false, error: 'Please enter a valid email address.' };
      }
      if (password.length < 1) {
        return { ok: false, error: 'Please enter your password.' };
      }

      const supabase = getSupabaseClient();
      if (!supabase) {
        return {
          ok: false,
          error: 'Supabase is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
        };
      }

      try {
        const res = await fetch(buildApiUrl('/api/v1/auth/login'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, password }),
        });

        const payload = (await res.json().catch(() => ({}))) as AuthApiPayload;

        if (!res.ok || !payload.session) {
          return {
            ok: false,
            error: payload.error?.message || `Unable to sign in (HTTP ${res.status}).`,
          };
        }

        const { data: sessionData, error: sessionErr } = await supabase.auth.setSession({
          access_token: payload.session.access_token,
          refresh_token: payload.session.refresh_token,
        });

        if (sessionErr || !sessionData.session) {
          return {
            ok: false,
            error: sessionErr?.message || 'Login succeeded, but session initialization failed.',
          };
        }

        setSession(sessionData.session);
        setProfile(
          payload.profile ?? (await fetchProfile(sessionData.session.user.id)),
        );

        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error while signing in. Please try again.' };
      }
    },
    [fetchProfile],
  );

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setProfile(null);
    return { ok: true };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      configured,
      loading,
      session,
      user: session?.user ?? null,
      profile,
      signUp,
      signIn,
      signOut,
      refreshProfile,
    }),
    [configured, loading, session, profile, signUp, signIn, signOut, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return context;
}
