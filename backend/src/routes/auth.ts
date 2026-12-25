import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/requireAuth';

const router = Router();

/**
 * GET /api/v1/auth/me — returns verified Supabase user + server-resolved RBAC role.
 */
router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.status(200).json({
    user: req.authUser,
  });
});

export default router;
