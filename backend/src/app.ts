import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';
import aiRouter from './routes/ai';
import chatRouter from './routes/chat';
import pushRouter from './routes/push';
import apiRouter from './routes';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigins,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(requestLogger);

  app.get('/', (_req, res) => {
    res.json({
      service: 'krikbuzz-live-api',
      phase: 'phase-1-foundation',
      health: '/api/v1/health',
    });
  });

  app.use('/api/ai', aiRouter);
  app.use('/api/chat', chatRouter);
  app.use('/api/push', pushRouter);
  app.use('/api/v1', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
