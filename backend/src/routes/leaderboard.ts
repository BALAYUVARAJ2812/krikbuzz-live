import { Router } from 'express';
import { getLeaderboard } from '../db/repository';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const limit = Number(req.query.limit ?? 25);
    const entries = await getLeaderboard(Number.isFinite(limit) ? limit : 25);
    res.status(200).json({ leaderboard: entries });
  } catch (error) {
    next(error);
  }
});

export default router;
