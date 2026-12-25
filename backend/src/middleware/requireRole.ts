import type { NextFunction, Response } from 'express';
import { AppError } from './errorHandler';
import type { AuthenticatedRequest, UserRole } from './requireAuth';

/**
 * Reusable RBAC middleware. Must be mounted AFTER `requireAuth`.
 * Never trusts role claims sent in request bodies, query params, or custom headers.
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
      return;
    }

    if (!allowedRoles.includes(req.authUser.role)) {
      next(
        new AppError(
          `Forbidden: requires role ${allowedRoles.join(' or ')}.`,
          403,
          'FORBIDDEN',
        ),
      );
      return;
    }

    next();
  };
}
