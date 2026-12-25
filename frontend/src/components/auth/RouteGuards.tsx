import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Skeleton } from '../ui/Skeleton';

function AuthGateSkeleton() {
  return (
    <div className="mx-auto max-w-3xl space-y-4 py-8">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-44 w-full rounded-3xl" />
    </div>
  );
}

/**
 * Blocks guest users from authenticated-only routes without flicker.
 */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <AuthGateSkeleton />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;

  return <>{children}</>;
}

/**
 * Redirects already-authenticated users away from login/register back to the main website.
 */
export function GuestOnlyRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) return <AuthGateSkeleton />;
  if (user) return <Navigate to="/" replace />;

  return <>{children}</>;
}
