import { Router } from 'express';
import { z } from 'zod';
import {
  createChatMessage,
  createPrediction,
  ensureDemoMatch,
  getMatchBySlug,
  getOverPredictionState,
  listBallsAfterSequence,
  listBallsForMatch,
  listChatMessages,
  listMatches,
  listUserPredictions,
  submitOverPrediction,
} from '../db/repository';
import { chatRateLimitMiddleware } from '../middleware/chatRateLimit';
import { AppError } from '../middleware/errorHandler';
import { createRateLimit } from '../middleware/rateLimit';
import { optionalAuth, requireAuth, type AuthenticatedRequest } from '../middleware/requireAuth';
import { requireRole } from '../middleware/requireRole';
import { moderateChatMessage } from '../services/aiModeration';
import { DEFAULT_SCORING_CONFIG } from '../services/predictionScoring';
import { wsHub } from '../services/wsHub';

const router = Router();

const predictionSchema = z.object({
  promptKey: z.string().trim().min(1).max(80),
  choice: z.string().trim().min(1).max(80),
});

const overPredictionSchema = z.object({
  innings: z.number().int().min(1).max(4),
  overNumber: z.number().int().min(0).max(49),
  predictedRuns: z.number().int().min(0).max(60),
  predictedWicket: z.boolean().default(false),
});

const chatSchema = z.object({
  body: z.string().trim().min(1, 'Message cannot be empty.').max(500, 'Message exceeds 500 characters.'),
});

const predictionRateLimit = createRateLimit({
  windowMs: 10_000,
  maxRequests: 10,
  message: 'Too many prediction updates. Please wait a moment.',
});

async function resolveMatchOr404(slug: string) {
  if (slug === 'demo') {
    return ensureDemoMatch();
  }
  const match = await getMatchBySlug(slug);
  if (!match) {
    throw new AppError(`Match not found: ${slug}`, 404, 'MATCH_NOT_FOUND');
  }
  return match;
}

// --- Public Match & History Endpoints (accessible without token) ---

router.get('/', async (_req, res, next) => {
  try {
    const matches = await listMatches();
    res.status(200).json({ matches });
  } catch (error) {
    next(error);
  }
});

router.get('/:slug', async (req, res, next) => {
  try {
    const match = await resolveMatchOr404(req.params.slug);
    res.status(200).json({ match });
  } catch (error) {
    next(error);
  }
});

router.get('/:slug/balls', async (req, res, next) => {
  try {
    const match = await resolveMatchOr404(String(req.params.slug));
    const limit = Number(req.query.limit ?? 120);
    const hasAfterSeq = req.query.afterSeq !== undefined;
    const afterSeq = Number(req.query.afterSeq);

    const balls =
      hasAfterSeq && Number.isFinite(afterSeq) && afterSeq >= 0
        ? await listBallsAfterSequence(match.id, afterSeq, Number.isFinite(limit) ? limit : 200)
        : await listBallsForMatch(match.id, Number.isFinite(limit) ? limit : 120);

    res.status(200).json({
      matchId: match.slug,
      latestSequence: match.last_sequence,
      scoreboard: match.state_json,
      balls,
    });
  } catch (error) {
    next(error);
  }
});

router.get('/:slug/chat', async (req, res, next) => {
  try {
    const match = await resolveMatchOr404(req.params.slug);
    const limit = Number(req.query.limit ?? 60);
    const messages = await listChatMessages(match.id, Number.isFinite(limit) ? limit : 60);
    res.status(200).json({ matchSlug: match.slug, messages });
  } catch (error) {
    next(error);
  }
});

// --- Protected Fan Endpoints (verified Supabase JWT + role fan|admin) ---

router.get(
  '/:slug/predictions/state',
  optionalAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const match = await resolveMatchOr404(String(req.params.slug));
      const state = await getOverPredictionState(match.id, req.authUser?.id);
      res.status(200).json({
        matchId: match.slug,
        scoringConfig: DEFAULT_SCORING_CONFIG,
        ...state,
      });
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  '/:slug/predictions/over',
  requireAuth,
  requireRole('fan', 'admin'),
  predictionRateLimit,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = overPredictionSchema.safeParse(req.body);
      if (!parsed.success) {
        next(
          new AppError(
            'Invalid over prediction payload.',
            400,
            'VALIDATION_ERROR',
            parsed.error.flatten(),
          ),
        );
        return;
      }

      const match = await resolveMatchOr404(String(req.params.slug));
      // Authoritative identity comes ONLY from verified Supabase JWT context.
      const prediction = await submitOverPrediction({
        matchId: match.id,
        userId: req.authUser!.id,
        innings: parsed.data.innings,
        overNumber: parsed.data.overNumber,
        predictedRuns: parsed.data.predictedRuns,
        predictedWicket: parsed.data.predictedWicket,
      });

      res.status(201).json({ prediction });
    } catch (error) {
      next(error);
    }
  },
);

router.get(
  '/:slug/predictions/me',
  requireAuth,
  requireRole('fan', 'admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const match = await resolveMatchOr404(String(req.params.slug));
      const predictions = await listUserPredictions(match.id, req.authUser!.id);
      res.status(200).json({ predictions });
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  '/:slug/predictions',
  requireAuth,
  requireRole('fan', 'admin'),
  predictionRateLimit,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = predictionSchema.safeParse(req.body);
      if (!parsed.success) {
        next(new AppError('Invalid prediction payload.', 400, 'VALIDATION_ERROR', parsed.error.flatten()));
        return;
      }

      const match = await resolveMatchOr404(String(req.params.slug));
      // Bind strictly to server-verified authUser.id — never trust user_id from body
      const prediction = await createPrediction({
        matchId: match.id,
        userId: req.authUser!.id,
        promptKey: parsed.data.promptKey,
        choice: parsed.data.choice,
      });

      res.status(201).json({ prediction });
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  '/:slug/chat',
  requireAuth,
  requireRole('fan', 'admin'),
  chatRateLimitMiddleware,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = chatSchema.safeParse(req.body);
      if (!parsed.success) {
        next(new AppError('Invalid chat message.', 400, 'VALIDATION_ERROR', parsed.error.flatten()));
        return;
      }

      const match = await resolveMatchOr404(String(req.params.slug));
      const moderation = await moderateChatMessage(parsed.data.body);
      if (moderation.decision === 'BLOCK') {
        res.status(422).json({
          success: false,
          error: 'MESSAGE_BLOCKED',
          message: 'Your message violates community guidelines.',
        });
        return;
      }

      const message = await createChatMessage({
        matchId: match.id,
        userId: req.authUser!.id,
        displayName: req.authUser!.username || req.authUser!.displayName,
        body: parsed.data.body,
      });

      wsHub.broadcastToMatch(match.slug, 'chat:message', {
        id: message.id,
        matchId: match.slug,
        user: {
          id: req.authUser!.id,
          username: req.authUser!.username || req.authUser!.displayName,
        },
        content: message.body,
        createdAt: message.created_at,
      });
      res.status(201).json({ message });
    } catch (error) {
      next(error);
    }
  },
);

export default router;
