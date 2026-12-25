import { Router } from 'express';
import adminRouter from './admin';
import aiRouter from './ai';
import authRouter from './auth';
import chatRouter from './chat';
import healthRouter from './health';
import leaderboardRouter from './leaderboard';
import matchesRouter from './matches';
import pushRouter from './push';

const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/ai', aiRouter);
apiRouter.use('/chat', chatRouter);
apiRouter.use('/matches', matchesRouter);
apiRouter.use('/leaderboard', leaderboardRouter);
apiRouter.use('/push', pushRouter);
apiRouter.use('/admin', adminRouter);

export default apiRouter;
