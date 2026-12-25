import type { NextFunction, Request, Response } from 'express';
import { getDatabasePool, isDatabaseConfigured } from '../db/pool';
import {
  getSupabaseAdminClient,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
  verifySupabaseJwt,
} from '../db/supabase';
import { AppError } from './errorHandler';

export type UserRole = 'fan' | 'admin';

export interface AuthUserContext {
  id: string;
  email?: string;
  role: UserRole;
  username: string;
  displayName: string;
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthUserContext;
}

async function resolveProfileForUser(
  userId: string,
  fallbackEmail?: string,
): Promise<Pick<AuthUserContext, 'role' | 'username' | 'displayName'>> {
  const defaultUsername = fallbackEmail?.split('@')[0] || `fan_${userId.slice(0, 6)}`;

  // Prefer PostgreSQL pool when configured
  if (isDatabaseConfigured()) {
    try {
      const { rows } = await getDatabasePool().query<{
        role: string;
        username: string;
        display_name: string;
      }>('SELECT role, username, display_name FROM public.profiles WHERE id = $1 LIMIT 1', [
        userId,
      ]);
      const row = rows[0];
      if (row) {
        return {
          role: row.role === 'admin' ? 'admin' : 'fan',
          username: row.username,
          displayName: row.display_name,
        };
      }
    } catch {
      // Fall through to Supabase admin client lookup if available
    }
  }

  if (isSupabaseAdminConfigured()) {
    const { data } = await getSupabaseAdminClient()
      .from('profiles')
      .select('role, username, display_name')
      .eq('id', userId)
      .maybeSingle();

    if (data) {
      return {
        role: data.role === 'admin' ? 'admin' : 'fan',
        username: data.username,
        displayName: data.display_name,
      };
    }
  }

  // Least-privilege default: ALWAYS 'fan' if profile row isn't loaded
  return {
    role: 'fan',
    username: defaultUsername,
    displayName: defaultUsername,
  };
}

export function extractBearerToken(header?: string): string | null {
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

/**
 * Verifies Supabase Auth Bearer JWT server-side using supabase.auth.getUser(token).
 * Never trusts decoded-but-unverified JWT claims or frontend-supplied roles.
 */
export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      next(new AppError('Authentication required: missing Bearer token.', 401, 'UNAUTHORIZED'));
      return;
    }

    if (!isSupabaseConfigured()) {
      next(
        new AppError(
          'Authentication service is not configured on this server.',
          503,
          'AUTH_NOT_CONFIGURED',
        ),
      );
      return;
    }

    const user = await verifySupabaseJwt(token);
    if (!user) {
      next(
        new AppError('Invalid or expired authentication token.', 401, 'INVALID_TOKEN'),
      );
      return;
    }

    const profile = await resolveProfileForUser(user.id, user.email);
    req.authUser = {
      id: user.id,
      email: user.email,
      ...profile,
    };

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Optional auth middleware for public endpoints that enrich output when a valid token is present.
 */
export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = extractBearerToken(req.headers.authorization);
    if (!token || !isSupabaseConfigured()) {
      next();
      return;
    }

    const user = await verifySupabaseJwt(token);
    if (user) {
      const profile = await resolveProfileForUser(user.id, user.email);
      req.authUser = {
        id: user.id,
        email: user.email,
        ...profile,
      };
    }

    next();
  } catch {
    next();
  }
}
