import {
  Activity,
  Database,
  MessageSquare,
  Radio,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { NavSectionId } from '../components/NavTabs';
import { StatusCard } from '../components/StatusCard';
import { fetchBackendHealth, type HealthResponse } from '../lib/api';

interface DashboardShellProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
}

const PLANNED_MODULES: Array<{
  id: Exclude<NavSectionId, 'centre'> | 'realtime';
  title: string;
  description: string;
  icon: typeof Activity;
  phase: string;
}> = [
  {
    id: 'realtime',
    title: 'Live Scoreboard & Ball Feed',
    description:
      'Always-live demo match engine, real-time WebSocket updates, and ball-by-ball commentary stream.',
    icon: Radio,
    phase: 'Planned',
  },
  {
    id: 'predictions',
    title: 'Match Predictions',
    description: 'Over-by-over fan polls and outcome scoring backed by PostgreSQL persistence.',
    icon: TrendingUp,
    phase: 'Planned',
  },
  {
    id: 'leaderboard',
    title: 'Fan Leaderboard',
    description: 'Live rankings aggregating prediction accuracy points across active matches.',
    icon: Trophy,
    phase: 'Planned',
  },
  {
    id: 'chat',
    title: 'Fan Chat',
    description: 'Match-scoped real-time conversation rooms with validation and moderation guardrails.',
    icon: MessageSquare,
    phase: 'Planned',
  },
  {
    id: 'ai',
    title: 'Ask the Match AI',
    description: 'Context-aware cricket Q&A grounded in verified match state and ball history.',
    icon: Sparkles,
    phase: 'Planned',
  },
];

const SECTION_COPY: Record<
  Exclude<NavSectionId, 'centre'>,
  { title: string; subtitle: string; note: string }
> = {
  predictions: {
    title: 'Match Predictions',
    subtitle: 'Prediction prompts and scoring logic are reserved for upcoming phases.',
    note: 'The backend API structure and PostgreSQL `predictions` table blueprint are ready.',
  },
  leaderboard: {
    title: 'Leaderboard',
    subtitle: 'Player and fan ranking views are reserved for upcoming phases.',
    note: 'User point tracking is modeled in the `users` table schema blueprint.',
  },
  chat: {
    title: 'Fan Chat',
    subtitle: 'Real-time fan chat and WebSocket channels are not implemented in Phase 1.',
    note: 'The `chat_messages` schema blueprint is prepared for match-scoped messaging.',
  },
  ai: {
    title: 'Ask the Match',
    subtitle: 'AI assistant and commentary generation are reserved for upcoming phases.',
    note: 'Environment variable placeholders (`AI_API_KEY`) are documented in `backend/.env.example`.',
  },
};

export function DashboardShell({ activeSection, onSelectSection }: DashboardShellProps) {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    const controller = new AbortController();
    try {
      const data = await fetchBackendHealth(controller.signal);
      setHealth(data);
    } catch (err) {
      setHealth(null);
      setError(err instanceof Error ? err.message : 'Unable to reach backend API.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  if (activeSection !== 'centre') {
    const content = SECTION_COPY[activeSection];
    return (
      <section className="mx-auto max-w-2xl py-8">
        <div className="rounded-2xl border border-slate-800/90 bg-[#0d1623]/90 p-6 sm:p-8">
          <span className="inline-flex items-center rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium tracking-wide text-amber-300 uppercase">
            Foundation Shell · Not Yet Active
          </span>
          <h1 className="mt-4 font-display text-2xl font-bold text-white sm:text-3xl">
            {content.title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">{content.subtitle}</p>
          <p className="mt-4 rounded-xl border border-slate-800 bg-[#070d14]/70 px-4 py-3 text-xs leading-relaxed text-slate-400">
            {content.note}
          </p>
          <button
            type="button"
            onClick={() => onSelectSection('centre')}
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400"
          >
            Back to Match Centre
          </button>
        </div>
      </section>
    );
  }

  const dbTone =
    health?.database.status === 'connected'
      ? 'emerald'
      : health?.database.status === 'unreachable'
        ? 'amber'
        : 'slate';

  const dbBadge =
    health?.database.status === 'connected'
      ? 'Connected'
      : health?.database.status === 'unreachable'
        ? 'Unreachable'
        : health
          ? 'Not Configured'
          : 'Unknown';

  return (
    <div className="space-y-8">
      {/* Hero Shell */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-800/90 bg-gradient-to-br from-[#0e1928] via-[#0b1320] to-[#08101a] p-6 sm:p-8">
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="relative max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Phase 1 · Project Foundation Ready
          </div>
          <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Real-time cricket match centre, built to scale.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
            Core frontend shell, Express API server, centralized error handling, and PostgreSQL
            schema architecture are initialized. Live match simulation, WebSockets, predictions,
            chat, and AI features are intentionally queued for Phase 2+.
          </p>
        </div>
      </section>

      {/* Foundation Health Check */}
      <section aria-labelledby="system-status-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="system-status-heading"
              className="font-display text-lg font-semibold text-white"
            >
              System Foundation Status
            </h2>
            <p className="text-xs text-slate-400">
              Live check against <code className="text-slate-300">/api/v1/health</code>
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadHealth()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0d1623] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-[#121f31] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Checking...' : 'Re-check API'}
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <StatusCard
            title="Backend API"
            description={
              loading
                ? 'Checking backend health endpoint...'
                : error
                  ? `Backend unreachable: ${error}`
                  : `${health?.service} v${health?.version} running in ${health?.environment} mode.`
            }
            icon={<Server className="h-5 w-5" />}
            badge={loading ? 'Checking' : error ? 'Offline' : 'Online'}
            badgeTone={loading ? 'slate' : error ? 'amber' : 'emerald'}
          >
            {health ? (
              <dl className="grid grid-cols-2 gap-2 border-t border-slate-800/80 pt-3 text-xs">
                <div>
                  <dt className="text-slate-500">Uptime</dt>
                  <dd className="mt-0.5 font-medium text-slate-200">{health.uptimeSeconds}s</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Endpoint</dt>
                  <dd className="mt-0.5 font-medium text-emerald-300">/api/v1/health</dd>
                </div>
              </dl>
            ) : null}
          </StatusCard>

          <StatusCard
            title="Database Layer"
            description={
              health
                ? health.database.message
                : 'Awaiting backend health response to inspect PostgreSQL pool status.'
            }
            icon={<Database className="h-5 w-5" />}
            badge={loading ? 'Checking' : dbBadge}
            badgeTone={loading ? 'slate' : dbTone}
          >
            <dl className="grid grid-cols-2 gap-2 border-t border-slate-800/80 pt-3 text-xs">
              <div>
                <dt className="text-slate-500">Engine</dt>
                <dd className="mt-0.5 font-medium text-slate-200">PostgreSQL (pg)</dd>
              </div>
              <div>
                <dt className="text-slate-500">Schema Blueprint</dt>
                <dd className="mt-0.5 font-medium text-slate-200">5 core tables</dd>
              </div>
            </dl>
          </StatusCard>
        </div>
      </section>

      {/* Planned Architecture Modules */}
      <section aria-labelledby="roadmap-heading" className="space-y-4">
        <div>
          <h2 id="roadmap-heading" className="font-display text-lg font-semibold text-white">
            Planned Modules (Phase 2+)
          </h2>
          <p className="text-xs text-slate-400">
            Architectural placeholders only — feature logic is deferred until Phase 1 sign-off.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PLANNED_MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <StatusCard
                key={mod.id}
                title={mod.title}
                description={mod.description}
                icon={<Icon className="h-5 w-5" />}
                badge={mod.phase}
                badgeTone="slate"
              />
            );
          })}
        </div>
      </section>
    </div>
  );
}
