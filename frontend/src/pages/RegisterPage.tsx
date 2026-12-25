import { AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { AuthFormLayout } from '../components/auth/AuthFormLayout';
import { Button } from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';

export function RegisterPage() {
  const { signUp, user, loading } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) {
    return <Navigate to="/profile" replace />;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setConfirmationMessage(null);
    setSubmitting(true);

    const result = await signUp({ username, email, password });
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error ?? 'Unable to create account.');
      return;
    }

    if (result.requiresEmailConfirmation) {
      setConfirmationMessage(
        'Account created! Please check your email inbox and confirm your address before signing in.',
      );
      toast.success('Confirmation email sent');
      return;
    }

    toast.success('Account created and signed in');
    navigate('/profile', { replace: true });
  };

  return (
    <AuthFormLayout
      title="Create your account"
      subtitle="Join predictors, follow live chases, and track your leaderboard climb."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#C7F464] hover:underline">
            Sign in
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

        {confirmationMessage ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-[#39D98A]/35 bg-[#39D98A]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[#39D98A]"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{confirmationMessage}</span>
          </div>
        ) : null}

        <div>
          <label htmlFor="reg-username" className="block text-xs font-medium text-[#CBD5E1]">
            Username
          </label>
          <input
            id="reg-username"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="e.g., arjun_yorker"
            className="mt-1.5 h-11 w-full rounded-xl border border-white/10 bg-[#0B101A] px-3.5 text-sm text-[#F5F7FA] placeholder-[#667085] focus:border-[#C7F464]/50 focus:outline-none"
          />
          <p className="mt-1 text-[11px] text-[#667085]">
            3–24 characters: letters, numbers, or underscores. Role defaults to fan.
          </p>
        </div>

        <div>
          <label htmlFor="reg-email" className="block text-xs font-medium text-[#CBD5E1]">
            Email address
          </label>
          <input
            id="reg-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="mt-1.5 h-11 w-full rounded-xl border border-white/10 bg-[#0B101A] px-3.5 text-sm text-[#F5F7FA] placeholder-[#667085] focus:border-[#C7F464]/50 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="reg-password" className="block text-xs font-medium text-[#CBD5E1]">
            Password
          </label>
          <div className="relative mt-1.5">
            <input
              id="reg-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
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
          {submitting ? 'Creating account...' : 'Create account'}
        </Button>
      </form>
    </AuthFormLayout>
  );
}
