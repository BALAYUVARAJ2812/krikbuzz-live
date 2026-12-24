import { Router } from 'express';
import healthRouter from './health';

const apiRouter = Router();

apiRouter.use('/health', healthRouter);

// Future Phase 2+ routes mount here:
// apiRouter.use('/matches', matchesRouter);
// apiRouter.use('/predictions', predictionsRouter);
// apiRouter.use('/leaderboard', leaderboardRouter);
// apiRouter.use('/chat', chatRouter);
// apiRouter.use('/ai', aiRouter);
// apiRouter.use('/auth', authRouter);

export default apiRouter;
