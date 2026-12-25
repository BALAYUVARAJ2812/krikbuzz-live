import { Router } from 'express';
import { z } from 'zod';
import { getDatabasePool, isDatabaseConfigured } from '../db/pool';
import {
  getSupabaseAdminClient,
  getSupabasePublicClient,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from '../db/supabase';
import { AppError } from '../middleware/errorHandler';
import { requireAuth, type AuthenticatedRequest } from '../middleware/requireAuth';

const router = Router();

const signupSchema = z.object({
  username: z
    .string()
    .trim()
    .regex(
      /^[a-zA-Z0-9_]{3,24}$/,
      'Username must be 3–24 characters using letters, numbers, or underscores only.',
    ),
  email: z.string().trim().email('Please enter a valid email address.').toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').toLowerCase(),
  password: z.string().min(1, 'Please enter your password.'),
});

async function fetchProfileRow(userId: string) {
  if (isDatabaseConfigured()) {
    const { rows } = await getDatabasePool().query(
      `SELECT id, username, display_name, avatar_url, role, points, created_at, updated_at
       FROM public.profiles
       WHERE id = $1
       LIMIT 1`,
      [userId],
    );
    if (rows[0]) return rows[0];
  }

  const { data } = await getSupabaseAdminClient()
    .from('profiles')
    .select('id, username, display_name, avatar_url, role, points, created_at, updated_at')
    .eq('id', userId)
    .maybeSingle();

  return data ?? null;
}

/**
 * POST /api/v1/auth/signup
 * Creates a confirmed Supabase Auth user + profile (role='fan') and returns a real Supabase session.
 */
router.post('/signup', async (req, res, next) => {
  try {
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message || 'Invalid registration details.';
      next(new AppError(firstError, 400, 'VALIDATION_ERROR', parsed.error.flatten()));
      return;
    }

    if (!isSupabaseConfigured() || !isSupabaseAdminConfigured() || !isDatabaseConfigured()) {
      next(new AppError('Authentication service is not configured.', 503, 'AUTH_NOT_CONFIGURED'));
      return;
    }

    const { username, email, password } = parsed.data;
    const pool = getDatabasePool();

    // Check duplicate email or username before creating auth user
    const existingEmail = await pool.query<{ id: string }>(
      'SELECT id FROM auth.users WHERE LOWER(email) = $1 LIMIT 1',
      [email],
    );
    if (existingEmail.rows.length > 0) {
      next(new AppError('Account already exists. Please log in.', 409, 'EMAIL_EXISTS'));
      return;
    }

    const existingUsername = await pool.query<{ id: string }>(
      'SELECT id FROM public.profiles WHERE LOWER(username) = LOWER($1) LIMIT 1',
      [username],
    );
    if (existingUsername.rows.length > 0) {
      next(new AppError('This username is already taken. Please choose another.', 409, 'USERNAME_EXISTS'));
      return;
    }

    const admin = getSupabaseAdminClient();
    const created = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        username,
        display_name: username,
      },
    });

    if (created.error || !created.data.user) {
      const msg = created.error?.message || 'Could not create account.';
      if (/already|registered|exists/i.test(msg)) {
        next(new AppError('Account already exists. Please log in.', 409, 'EMAIL_EXISTS'));
        return;
      }
      next(new AppError(msg, 400, 'SIGNUP_FAILED'));
      return;
    }

    const userId = created.data.user.id;

    // Ensure profile row exists with role='fan' (trigger creates it; fallback upsert if needed)
    let profile = await fetchProfileRow(userId);
    if (!profile) {
      await pool.query(
        `INSERT INTO public.profiles (id, username, display_name, role, points)
         VALUES ($1, $2, $2, 'fan', 0)
         ON CONFLICT (id) DO NOTHING`,
        [userId, username],
      );
      profile = await fetchProfileRow(userId);
    }

    // Establish real Supabase Auth session
    const pub = getSupabasePublicClient();
    const signedIn = await pub.auth.signInWithPassword({ email, password });

    if (signedIn.error || !signedIn.data.session) {
      next(
        new AppError(
          signedIn.error?.message || 'Account created, but failed to establish session.',
          500,
          'SESSION_ERROR',
        ),
      );
      return;
    }

    res.status(201).json({
      success: true,
      user: {
        id: userId,
        email,
      },
      profile,
      session: {
        access_token: signedIn.data.session.access_token,
        refresh_token: signedIn.data.session.refresh_token,
        expires_at: signedIn.data.session.expires_at,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/auth/login
 * Verifies credentials via Supabase Auth and returns distinct errors for unregistered email vs wrong password.
 */
router.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message || 'Invalid login credentials.';
      next(new AppError(firstError, 400, 'VALIDATION_ERROR', parsed.error.flatten()));
      return;
    }

    if (!isSupabaseConfigured() || !isSupabaseAdminConfigured() || !isDatabaseConfigured()) {
      next(new AppError('Authentication service is not configured.', 503, 'AUTH_NOT_CONFIGURED'));
      return;
    }

    const { email, password } = parsed.data;
    const pool = getDatabasePool();

    const userLookup = await pool.query<{ id: string }>(
      'SELECT id FROM auth.users WHERE LOWER(email) = $1 LIMIT 1',
      [email],
    );

    if (userLookup.rows.length === 0) {
      next(new AppError('Account not found. Please register first.', 404, 'ACCOUNT_NOT_FOUND'));
      return;
    }

    const pub = getSupabasePublicClient();
    const signedIn = await pub.auth.signInWithPassword({ email, password });

    if (signedIn.error || !signedIn.data.session || !signedIn.data.user) {
      next(new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS'));
      return;
    }

    const profile = await fetchProfileRow(signedIn.data.user.id);

    res.status(200).json({
      success: true,
      user: {
        id: signedIn.data.user.id,
        email: signedIn.data.user.email,
      },
      profile,
      session: {
        access_token: signedIn.data.session.access_token,
        refresh_token: signedIn.data.session.refresh_token,
        expires_at: signedIn.data.session.expires_at,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/auth/me — returns verified Supabase user + server-resolved RBAC role.
 */
router.get('/me', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const profile = await fetchProfileRow(req.authUser!.id);
    res.status(200).json({
      user: req.authUser,
      profile,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
