import { Router } from 'express';
import adminRouter from './admin';
import authRouter from './auth';
import healthRouter from './health';
import leaderboardRouter from './leaderboard';
import matchesRouter from './matches';

const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/matches', matchesRouter);
apiRouter.use('/leaderboard', leaderboardRouter);
apiRouter.use('/admin', adminRouter);

export default apiRouter;
