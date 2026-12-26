import { Router } from 'express';
import { z } from 'zod';
import {
  ensureDemoMatch,
  getGroundedMatchContext,
  getInningsSummary,
  getMatchBySlug,
  listBallCommentary,
  saveInningsSummary,
  saveMatchQaHistory,
} from '../db/repository';
import { AppError } from '../middleware/errorHandler';
import { createRateLimit } from '../middleware/rateLimit';
import { optionalAuth, type AuthenticatedRequest } from '../middleware/requireAuth';
import { answerMatchQuestion, generateInningsHighlights } from '../services/aiCricket';

const router = Router();

const askRateLimit = createRateLimit({
  windowMs: 60_000,
  maxRequests: 10,
  message: 'Too many Ask the Match requests. Please wait a few seconds before asking again.',
});

const askSchema = z.object({
  matchId: z.string().trim().min(1, 'matchId is required.').max(80),
  question: z
    .string()
    .trim()
    .min(2, 'Question must be at least 2 characters.')
    .max(500, 'Question cannot exceed 500 characters.'),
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
 * POST /api/ai/ask
 * Answers match questions strictly grounded in PostgreSQL data for the selected match.
 */
router.post('/ask', optionalAuth, askRateLimit, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = askSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError('Invalid Ask the Match payload.', 400, 'VALIDATION_ERROR', parsed.error.flatten()));
      return;
    }

    const { match, context } = await getGroundedMatchContext(parsed.data.matchId);
    const result = await answerMatchQuestion(parsed.data.question, context);

    try {
      await saveMatchQaHistory({
        matchId: match.id,
        userId: req.authUser?.id ?? null,
        question: parsed.data.question,
        answer: result.answer,
        refused: result.refused,
      });
    } catch {
      // Non-fatal if QA log fails
    }

    res.status(200).json({
      success: true,
      matchId: match.slug,
      question: parsed.data.question,
      answer: result.answer,
      refused: result.refused,
      metricStrip: result.metricStrip,
      model: result.model,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/ai/commentary/:matchId
 */
router.get('/commentary/:matchId', async (req, res, next) => {
  try {
    const match = await resolveMatchOr404(String(req.params.matchId));
    const limit = Number(req.query.limit ?? 60);
    const commentary = await listBallCommentary(match.id, Number.isFinite(limit) ? limit : 60);

    res.status(200).json({
      success: true,
      matchId: match.slug,
      commentary,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/ai/summary/:matchId/:innings
 */
router.get('/summary/:matchId/:innings', async (req, res, next) => {
  try {
    const innings = Number(req.params.innings);
    if (!Number.isInteger(innings) || innings < 1 || innings > 4) {
      next(new AppError('Innings must be an integer between 1 and 4.', 400, 'VALIDATION_ERROR'));
      return;
    }

    const match = await resolveMatchOr404(String(req.params.matchId));
    const summary = await getInningsSummary(match.id, innings);

    res.status(200).json({
      success: true,
      matchId: match.slug,
      innings,
      summary,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/ai/summary/:matchId/:innings
 * Idempotent: returns existing summary if already generated, otherwise generates 3 grounded highlights.
 */
router.post('/summary/:matchId/:innings', async (req, res, next) => {
  try {
    const innings = Number(req.params.innings);
    if (!Number.isInteger(innings) || innings < 1 || innings > 4) {
      next(new AppError('Innings must be an integer between 1 and 4.', 400, 'VALIDATION_ERROR'));
      return;
    }

    const match = await resolveMatchOr404(String(req.params.matchId));
    const existing = await getInningsSummary(match.id, innings);
    if (existing) {
      res.status(200).json({
        success: true,
        matchId: match.slug,
        innings,
        summary: existing,
        cached: true,
      });
      return;
    }

    const { context } = await getGroundedMatchContext(match.slug, innings);
    if (context.totalDeliveriesCommitted === 0) {
      next(
        new AppError(
          `No deliveries found for innings ${innings} of match '${match.slug}'.`,
          400,
          'INNINGS_EMPTY',
        ),
      );
      return;
    }

    const generated = await generateInningsHighlights(context);
    if (!generated) {
      next(new AppError('AI summary service is temporarily unavailable.', 503, 'AI_UNAVAILABLE'));
      return;
    }

    const saved =
      (await saveInningsSummary({
        matchId: match.id,
        innings,
        highlights: generated.highlights,
        modelName: generated.model,
      })) ?? (await getInningsSummary(match.id, innings));

    res.status(201).json({
      success: true,
      matchId: match.slug,
      innings,
      summary: saved,
      cached: false,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
