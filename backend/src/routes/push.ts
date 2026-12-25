import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler';
import { optionalAuth, type AuthenticatedRequest } from '../middleware/requireAuth';
import {
  getVapidPublicKey,
  removePushSubscription,
  savePushSubscription,
} from '../services/pushService';

const router = Router();

const subscribeSchema = z.object({
  matchSlug: z.string().trim().min(1).max(80).default('demo'),
  subscription: z.object({
    endpoint: z.string().url(),
    keys: z.object({
      p256dh: z.string().min(1),
      auth: z.string().min(1),
    }),
  }),
});

const unsubscribeSchema = z.object({
  endpoint: z.string().url(),
});

router.get('/vapid-public-key', (_req, res) => {
  const publicKey = getVapidPublicKey();
  if (!publicKey) {
    res.status(503).json({
      success: false,
      error: 'PUSH_NOT_CONFIGURED',
      message: 'Web Push VAPID keys are not configured on the server.',
    });
    return;
  }

  res.status(200).json({
    success: true,
    publicKey,
  });
});

router.post('/subscribe', optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = subscribeSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError('Invalid push subscription payload.', 400, 'VALIDATION_ERROR', parsed.error.flatten()));
      return;
    }

    await savePushSubscription({
      userId: req.authUser?.id ?? null,
      matchSlug: parsed.data.matchSlug,
      endpoint: parsed.data.subscription.endpoint,
      p256dh: parsed.data.subscription.keys.p256dh,
      auth: parsed.data.subscription.keys.auth,
    });

    res.status(201).json({ success: true });
  } catch (error) {
    next(error);
  }
});

router.post('/unsubscribe', async (req, res, next) => {
  try {
    const parsed = unsubscribeSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError('Invalid unsubscribe payload.', 400, 'VALIDATION_ERROR'));
      return;
    }

    await removePushSubscription(parsed.data.endpoint);
    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
});

export default router;
