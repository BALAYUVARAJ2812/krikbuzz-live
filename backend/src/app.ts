import cors, { type CorsOptions } from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';
import aiRouter from './routes/ai';
import chatRouter from './routes/chat';
import pushRouter from './routes/push';
import apiRouter from './routes';

const VERCEL_DEPLOYMENT_PATTERN = /^https:\/\/krikbuzz-live(-[a-z0-9-]+)?\.vercel\.app$/i;

function isAllowedOrigin(origin: string): boolean {
  const normalized = origin.trim().replace(/\/+$/, '');
  return env.corsOrigins.includes(normalized) || VERCEL_DEPLOYMENT_PATTERN.test(normalized);
}

const corsOptions: CorsOptions = {
  origin(origin, callback) {
    // Allow non-browser / same-origin requests (curl, Render health checks, server-to-server)
    if (!origin) {
      callback(null, true);
      return;
    }

    if (isAllowedOrigin(origin)) {
      callback(null, true);
      return;
    }

    callback(new Error(`Origin not allowed by CORS: ${origin}`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  optionsSuccessStatus: 204,
};

export function createApp() {
  const app = express();
  const corsMiddleware = cors(corsOptions);

  app.disable('x-powered-by');
  app.use(corsMiddleware);
  app.options('*', corsMiddleware);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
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
