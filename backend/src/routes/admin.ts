import { Router } from 'express';
import { z } from 'zod';
import {
  deleteChatMessage,
  ensureDemoMatch,
  getMatchBySlug,
  settlePredictions,
  updateMatchMetadata,
} from '../db/repository';
import { AppError } from '../middleware/errorHandler';
import { requireAuth } from '../middleware/requireAuth';
import { requireRole } from '../middleware/requireRole';
import { ballSimulator } from '../services/ballSimulator';
import { wsHub } from '../services/wsHub';

const router = Router();

// Every admin route requires BOTH a verified Supabase JWT AND authoritative role = 'admin'.
router.use(requireAuth, requireRole('admin'));

const updateMatchSchema = z.object({
  status: z.enum(['scheduled', 'live', 'innings_break', 'completed']).optional(),
  title: z.string().trim().min(2).max(160).optional(),
  venue: z.string().trim().min(2).max(160).optional(),
});

const settlePredictionSchema = z.object({
  promptKey: z.string().trim().min(1).max(80),
  winningChoice: z.string().trim().min(1).max(80),
  rewardPoints: z.number().int().min(1).max(1000).optional(),
});

router.get('/simulator/status', (_req, res) => {
  res.status(200).json({ simulator: ballSimulator.getStatus() });
});

router.post('/simulator/start', (_req, res) => {
  res.status(200).json({ simulator: ballSimulator.start() });
});

router.post('/simulator/stop', (_req, res) => {
  res.status(200).json({ simulator: ballSimulator.stop() });
});

router.post('/simulator/tick', async (_req, res, next) => {
  try {
    const result = await ballSimulator.tick();
    res.status(200).json({ result, simulator: ballSimulator.getStatus() });
  } catch (error) {
    next(error);
  }
});

router.post('/simulator/reset', async (_req, res, next) => {
  try {
    const match = await ballSimulator.reset();
    res.status(200).json({ match, simulator: ballSimulator.getStatus() });
  } catch (error) {
    next(error);
  }
});

router.patch('/matches/:slug', async (req, res, next) => {
  try {
    const parsed = updateMatchSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError('Invalid match update payload.', 400, 'VALIDATION_ERROR', parsed.error.flatten()));
      return;
    }

    const updated = await updateMatchMetadata(String(req.params.slug), parsed.data);
    if (!updated) {
      next(new AppError('Match not found.', 404, 'MATCH_NOT_FOUND'));
      return;
    }

    res.status(200).json({ match: updated });
  } catch (error) {
    next(error);
  }
});

router.post('/matches/:slug/predictions/settle', async (req, res, next) => {
  try {
    const parsed = settlePredictionSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError('Invalid settlement payload.', 400, 'VALIDATION_ERROR', parsed.error.flatten()));
      return;
    }

    const slug = String(req.params.slug);
    const match = slug === 'demo' ? await ensureDemoMatch() : await getMatchBySlug(slug);
    if (!match) {
      next(new AppError(`Match not found: ${slug}`, 404, 'MATCH_NOT_FOUND'));
      return;
    }

    const settledCount = await settlePredictions({
      matchId: match.id,
      promptKey: parsed.data.promptKey,
      winningChoice: parsed.data.winningChoice,
      rewardPoints: parsed.data.rewardPoints,
    });

    wsHub.broadcastToMatch(match.slug, 'prediction:scored', {
      promptKey: parsed.data.promptKey,
      winningChoice: parsed.data.winningChoice,
      settledCount,
    });

    res.status(200).json({ settledCount });
  } catch (error) {
    next(error);
  }
});

router.delete('/chat/:messageId', async (req, res, next) => {
  try {
    const idCheck = z.string().uuid().safeParse(req.params.messageId);
    if (!idCheck.success) {
      next(new AppError('Invalid chat message ID format (UUID required).', 400, 'VALIDATION_ERROR'));
      return;
    }

    const deleted = await deleteChatMessage(idCheck.data);
    if (!deleted) {
      next(new AppError('Chat message not found.', 404, 'MESSAGE_NOT_FOUND'));
      return;
    }

    wsHub.broadcastAll('chat:deleted', { messageId: deleted.id, matchId: deleted.match_id });
    res.status(200).json({ deleted });
  } catch (error) {
    next(error);
  }
});

export default router;
