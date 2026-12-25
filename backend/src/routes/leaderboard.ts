import { Router } from 'express';
import { ensureDemoMatch, getLeaderboard, getMatchBySlug } from '../db/repository';
import { AppError } from '../middleware/errorHandler';
import { optionalAuth, type AuthenticatedRequest } from '../middleware/requireAuth';

const router = Router();

router.get('/', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const limit = Number(req.query.limit ?? 25);
    const matchSlug = typeof req.query.match === 'string' ? req.query.match.trim() : '';

    let matchId: string | undefined;
    if (matchSlug) {
      const match =
        matchSlug === 'demo' ? await ensureDemoMatch() : await getMatchBySlug(matchSlug);
      if (!match) {
        next(new AppError(`Match not found: ${matchSlug}`, 404, 'MATCH_NOT_FOUND'));
        return;
      }
      matchId = match.id;
    }

    const entries = await getLeaderboard({
      limit: Number.isFinite(limit) ? limit : 25,
      matchId,
    });

    const currentUserEntry = req.authUser
      ? entries.find((e) => e.id === req.authUser!.id) ?? null
      : null;

    res.status(200).json({
      scope: matchId ? 'match' : 'overall',
      matchSlug: matchSlug || null,
      leaderboard: entries,
      currentUserEntry,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
