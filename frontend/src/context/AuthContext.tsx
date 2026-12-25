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
import { getSupabaseClient, isFrontendSupabaseConfigured } from '../lib/supabase';

export interface UserProfile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  role: 'fan' | 'moderator' | 'admin';
  points: number;
  created_at: string;
  updated_at: string;
}

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  requiresEmailConfirmation?: boolean;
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
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      setSession(data.session);
      if (data.session?.user?.id) {
        const fetched = await fetchProfile(data.session.user.id);
        if (mounted) setProfile(fetched);
      }
      setLoading(false);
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
          error:
            'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to frontend/.env.',
        };
      }

      // Role is NEVER sent from the client — database trigger assigns role='fan'.
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            username: cleanUsername,
            display_name: cleanUsername,
          },
          emailRedirectTo: `${window.location.origin}/login`,
        },
      });

      if (error) {
        return { ok: false, error: error.message };
      }

      // Supabase returns empty identities array when email already exists and confirmation is enabled.
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return { ok: false, error: 'An account with this email already exists.' };
      }

      if (!data.session) {
        return { ok: true, requiresEmailConfirmation: true };
      }

      setSession(data.session);
      if (data.user?.id) {
        const fetched = await fetchProfile(data.user.id);
        setProfile(fetched);
      }

      return { ok: true, requiresEmailConfirmation: false };
    },
    [fetchProfile],
  );

  const signIn = useCallback(
    async ({ email, password }: { email: string; password: string }): Promise<AuthActionResult> => {
      const cleanEmail = email.trim().toLowerCase();

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return { ok: false, error: 'Please enter a valid email address.' };
      }
      if (password.length < 6) {
        return { ok: false, error: 'Please enter your password.' };
      }

      const supabase = getSupabaseClient();
      if (!supabase) {
        return {
          ok: false,
          error:
            'Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to frontend/.env.',
        };
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) {
        return { ok: false, error: error.message };
      }

      setSession(data.session);
      if (data.user?.id) {
        const fetched = await fetchProfile(data.user.id);
        setProfile(fetched);
      }

      return { ok: true };
    },
    [fetchProfile],
  );

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setSession(null);
      setProfile(null);
      return {
        ok: false,
        error: 'Supabase is not configured yet; no remote session to sign out of.',
      };
    }

    const { error } = await supabase.auth.signOut();
    if (error) {
      return { ok: false, error: error.message };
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
