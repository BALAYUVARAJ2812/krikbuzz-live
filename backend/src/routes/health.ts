import { Router } from 'express';
import { env } from '../config/env';
import { checkDatabaseHealth } from '../db/pool';
import { checkSupabaseHealth } from '../db/supabase';
import type { HealthPayload } from '../types/api';

const router = Router();

router.get('/', async (_req, res, next) => {
  try {
    const [database, supabase] = await Promise.all([
      checkDatabaseHealth(),
      checkSupabaseHealth(),
    ]);

    const payload: HealthPayload = {
      service: 'krikbuzz-live-api',
      version: '0.1.0',
      status: 'ok',
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      database,
      supabase,
    };

    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
});

export default router;
