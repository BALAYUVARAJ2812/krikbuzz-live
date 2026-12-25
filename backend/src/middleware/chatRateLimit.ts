import type { NextFunction, Response } from 'express';
import { getDatabasePool, isDatabaseConfigured } from '../db/pool';
import { AppError } from './errorHandler';
import type { AuthenticatedRequest } from './requireAuth';

const MAX_MESSAGES_PER_WINDOW = 5;
const WINDOW_SECONDS = 10;

/**
 * Concurrency-safe, multi-instance PostgreSQL rolling 10-second rate limiter.
 * Keyed strictly by authenticated user ID (`req.authUser.id`), never IP alone.
 */
export async function checkChatRateLimit(userId: string): Promise<{
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}> {
  if (!isDatabaseConfigured()) {
    throw new AppError(
      'Database is not configured for rate limiting.',
      503,
      'DATABASE_NOT_CONFIGURED',
    );
  }

  const pool = getDatabasePool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Serialize concurrent requests for the same user across all backend instances.
    await client.query('SELECT id FROM public.profiles WHERE id = $1 FOR UPDATE', [userId]);

    // Prune expired records older than 60s for this user to keep the table compact.
    await client.query(
      `DELETE FROM public.chat_rate_limits
       WHERE user_id = $1 AND created_at < NOW() - INTERVAL '60 seconds'`,
      [userId],
    );

    const windowRes = await client.query<{ created_at: string }>(
      `SELECT created_at
       FROM public.chat_rate_limits
       WHERE user_id = $1 AND created_at >= NOW() - ($2 * INTERVAL '1 second')
       ORDER BY created_at ASC`,
      [userId, WINDOW_SECONDS],
    );

    if (windowRes.rows.length >= MAX_MESSAGES_PER_WINDOW) {
      const oldestMs = new Date(windowRes.rows[0]!.created_at).getTime();
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((oldestMs + WINDOW_SECONDS * 1000 - Date.now()) / 1000),
      );
      await client.query('COMMIT');
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      };
    }

    await client.query(
      `INSERT INTO public.chat_rate_limits (user_id) VALUES ($1)`,
      [userId],
    );

    await client.query('COMMIT');
    return {
      allowed: true,
      remaining: Math.max(0, MAX_MESSAGES_PER_WINDOW - (windowRes.rows.length + 1)),
      retryAfterSeconds: 0,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function chatRateLimitMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.authUser?.id) {
      next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
      return;
    }

    const verdict = await checkChatRateLimit(req.authUser.id);
    if (!verdict.allowed) {
      res.setHeader('Retry-After', String(verdict.retryAfterSeconds));
      res.status(429).json({
        success: false,
        error: 'RATE_LIMIT_EXCEEDED',
        message: `Rate limit exceeded: max ${MAX_MESSAGES_PER_WINDOW} messages every ${WINDOW_SECONDS} seconds.`,
        retryAfterSeconds: verdict.retryAfterSeconds,
      });
      return;
    }

    next();
  } catch (error) {
    next(error);
  }
}
