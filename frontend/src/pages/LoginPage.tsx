import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { AuthFormLayout } from '../components/auth/AuthFormLayout';
import { Button } from '../components/ui/Button';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    await new Promise((resolve) => setTimeout(resolve, 450));
    setSubmitting(false);

    setError(
      'Authentication backend endpoint is not implemented yet. No session was created (Phase 2 UI preview).',
    );
    toast.info('Backend auth not connected yet', {
      description: 'Phase 1 intentionally deferred /api/v1/auth routes.',
    });
  };

  return (
    <AuthFormLayout
      title="Welcome back"
      subtitle="Sign in to sync your prediction streaks and favourite teams."
      footer={
        <>
          New to Krikbuzz Live?{' '}
          <Link to="/register" className="font-semibold text-[#C7F464] hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[#FF5C68]/35 bg-[#FF5C68]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[#FF7A84]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <div>
          <label htmlFor="login-email" className="block text-xs font-medium text-[#CBD5E1]">
            Email address
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="mt-1.5 h-11 w-full rounded-xl border border-white/10 bg-[#0B101A] px-3.5 text-sm text-[#F5F7FA] placeholder-[#667085] focus:border-[#C7F464]/50 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="login-password" className="block text-xs font-medium text-[#CBD5E1]">
            Password
          </label>
          <div className="relative mt-1.5">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="h-11 w-full rounded-xl border border-white/10 bg-[#0B101A] pr-11 pl-3.5 text-sm text-[#F5F7FA] placeholder-[#667085] focus:border-[#C7F464]/50 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute top-1/2 right-3 -translate-y-1/2 text-[#98A2B3] hover:text-[#F5F7FA]"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={submitting}>
          {submitting ? 'Checking...' : 'Sign in'}
        </Button>

        <p className="text-center text-[11px] text-[#667085]">
          Want to preview the profile screen?{' '}
          <Link to="/profile" className="text-[#CBD5E1] underline hover:text-[#C7F464]">
            View Profile Shell
          </Link>
        </p>
      </form>
    </AuthFormLayout>
  );
}
