import type { NextFunction, Response } from 'express';
import { AppError } from './errorHandler';
import type { AuthenticatedRequest } from './requireAuth';

interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  message?: string;
}

/**
 * Lightweight in-memory sliding-window rate limiter keyed by authenticated user ID or IP.
 * Suitable for single-instance hackathon deployments; swap to Redis for multi-instance scale.
 */
export function createRateLimit({ windowMs, maxRequests, message }: RateLimitOptions) {
  const buckets = new Map<string, number[]>();

  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const key = req.authUser?.id || req.ip || 'unknown';
    const now = Date.now();
    const cutoff = now - windowMs;

    const existing = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);
    if (existing.length >= maxRequests) {
      const retryAfterSeconds = Math.ceil(((existing[0] ?? now) + windowMs - now) / 1000);
      res.setHeader('Retry-After', String(Math.max(1, retryAfterSeconds)));
      next(
        new AppError(
          message ?? 'Too many requests. Please wait a moment and try again.',
          429,
          'RATE_LIMITED',
        ),
      );
      return;
    }

    existing.push(now);
    buckets.set(key, existing);

    // Opportunistic cleanup so the map stays small
    if (buckets.size > 500) {
      for (const [k, timestamps] of buckets) {
        const fresh = timestamps.filter((ts) => ts > cutoff);
        if (fresh.length === 0) buckets.delete(k);
        else buckets.set(k, fresh);
      }
    }

    next();
  };
}
