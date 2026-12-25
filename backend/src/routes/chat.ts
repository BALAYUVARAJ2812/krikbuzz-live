import { Router } from 'express';
import { z } from 'zod';
import {
  createChatMessage,
  ensureDemoMatch,
  getMatchBySlug,
  listChatMessages,
} from '../db/repository';
import { chatRateLimitMiddleware } from '../middleware/chatRateLimit';
import { AppError } from '../middleware/errorHandler';
import { requireAuth, type AuthenticatedRequest } from '../middleware/requireAuth';
import { requireRole } from '../middleware/requireRole';
import { moderateChatMessage } from '../services/aiModeration';
import { wsHub } from '../services/wsHub';

const router = Router();

const createMessageSchema = z.object({
  matchId: z.string().trim().min(1, 'matchId is required.').max(80),
  content: z
    .string()
    .trim()
    .min(1, 'Message content cannot be empty.')
    .max(500, 'Message content cannot exceed 500 characters.'),
});

async function resolveMatchOr404(matchIdOrSlug: string) {
  if (matchIdOrSlug === 'demo') {
    return ensureDemoMatch();
  }
  const match = await getMatchBySlug(matchIdOrSlug);
  if (!match) {
    throw new AppError(`Match not found: ${matchIdOrSlug}`, 404, 'MATCH_NOT_FOUND');
  }
  return match;
}

/**
 * GET /api/chat/messages?matchId=demo&limit=50&before=<ISO>
 * Authenticated retrieval of chronological approved chat messages.
 */
router.get(
  '/messages',
  requireAuth,
  requireRole('fan', 'admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const matchIdParam = typeof req.query.matchId === 'string' ? req.query.matchId.trim() : '';
      if (!matchIdParam) {
        next(new AppError('Query parameter matchId is required.', 400, 'VALIDATION_ERROR'));
        return;
      }

      const limitRaw = Number(req.query.limit ?? 50);
      const limit = Number.isFinite(limitRaw) ? Math.min(100, Math.max(1, limitRaw)) : 50;
      const before = typeof req.query.before === 'string' ? req.query.before.trim() : undefined;

      if (before && Number.isNaN(Date.parse(before))) {
        next(new AppError('Invalid cursor timestamp in before parameter.', 400, 'VALIDATION_ERROR'));
        return;
      }

      const match = await resolveMatchOr404(matchIdParam);
      const rows = await listChatMessages(match.id, limit, before);

      const messages = rows.map((row) => ({
        id: row.id,
        matchId: match.slug,
        content: row.body,
        createdAt: row.created_at,
        user: {
          id: row.user_id,
          username: row.username || row.display_name,
        },
      }));

      res.status(200).json({
        success: true,
        matchId: match.slug,
        messages,
        nextCursor: messages.length === limit ? messages[0]?.createdAt ?? null : null,
      });
    } catch (error) {
      next(error);
    }
  },
);

/**
 * POST /api/chat/messages
 * Flow: JWT Auth -> Validation -> Match Check -> PG Rolling Rate Limit -> AI Moderation -> Persist -> WS Broadcast.
 */
router.post(
  '/messages',
  requireAuth,
  requireRole('fan', 'admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = createMessageSchema.safeParse(req.body);
      if (!parsed.success) {
        next(
          new AppError(
            'Invalid chat message payload.',
            400,
            'VALIDATION_ERROR',
            parsed.error.flatten(),
          ),
        );
        return;
      }

      const match = await resolveMatchOr404(parsed.data.matchId);

      // Apply PostgreSQL rolling 10s rate limit AFTER match validation
      let rateLimitPassed = false;
      await new Promise<void>((resolve, reject) => {
        void chatRateLimitMiddleware(req, res, (err?: unknown) => {
          if (err) {
            reject(err);
            return;
          }
          if (!res.headersSent) {
            rateLimitPassed = true;
          }
          resolve();
        });
      });

      if (!rateLimitPassed) {
        return;
      }

      // Run AI abuse moderation BEFORE saving or broadcasting
      const moderation = await moderateChatMessage(parsed.data.content);
      if (moderation.decision === 'BLOCK') {
        res.status(422).json({
          success: false,
          error: 'MESSAGE_BLOCKED',
          message: 'Your message violates community guidelines.',
        });
        return;
      }

      // Persist approved message using authoritative authenticated identity (no impersonation)
      const saved = await createChatMessage({
        matchId: match.id,
        userId: req.authUser!.id,
        displayName: req.authUser!.username || req.authUser!.displayName,
        body: parsed.data.content,
      });

      const payload = {
        id: saved.id,
        matchId: match.slug,
        user: {
          id: req.authUser!.id,
          username: req.authUser!.username || req.authUser!.displayName,
        },
        content: saved.body,
        createdAt: saved.created_at,
      };

      // Broadcast only after successful PostgreSQL persistence
      wsHub.broadcastToMatch(match.slug, 'chat:message', payload);

      res.status(201).json({
        success: true,
        message: {
          id: saved.id,
          matchId: match.slug,
          content: saved.body,
          createdAt: saved.created_at,
          user: payload.user,
        },
      });
    } catch (error) {
      next(error);
    }
  },
);

export default router;
