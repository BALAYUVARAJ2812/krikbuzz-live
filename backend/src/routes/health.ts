import { Router } from 'express';
import { env } from '../config/env';
import { checkDatabaseHealth } from '../db/pool';
import type { HealthPayload } from '../types/api';

const router = Router();

router.get('/', async (_req, res, next) => {
  try {
    const database = await checkDatabaseHealth();
    const payload: HealthPayload = {
      service: 'krikbuzz-live-api',
      version: '0.1.0',
      status: 'ok',
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      database,
    };

    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
});

export default router;
