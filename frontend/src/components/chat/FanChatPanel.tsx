import { AlertCircle, MessageSquare, Send, ShieldAlert, Users } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { authorizedFetch, connectMatchSocket, mergeUniqueById } from '../../lib/realtime';
import { Badge } from '../ui/Badge';
import { EmptyState } from '../ui/EmptyState';

interface ChatMessageItem {
  id: string;
  matchId: string;
  content: string;
  createdAt: string;
  user: {
    id: string | null;
    username: string;
  };
}

interface FanChatPanelProps {
  matchSlug: string;
  matchLabel: string;
  compact?: boolean;
}

const ACCENTS = ['#C7F464', '#39D98A', '#60A5FA', '#F59E0B', '#A78BFA', '#F472B6'];

function colorForUsername(username: string): string {
  let hash = 0;
  for (let i = 0; i < username.length; i += 1) {
    hash = (hash * 31 + username.charCodeAt(i)) | 0;
  }
  return ACCENTS[Math.abs(hash) % ACCENTS.length] ?? '#C7F464';
}

function initialsForUsername(username: string): string {
  const clean = username.replace(/[^a-zA-Z0-9]/g, '');
  return (clean.slice(0, 2) || 'KB').toUpperCase();
}

export function FanChatPanel({ matchSlug, matchLabel, compact = false }: FanChatPanelProps) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [wsStatus, setWsStatus] = useState<'connecting' | 'open' | 'closed'>('connecting');
  const [errorBanner, setErrorBanner] = useState<{
    tone: 'moderation' | 'ratelimit' | 'error';
    text: string;
  } | null>(null);
  const [draft, setDraft] = useState('');
  const scrollEndRef = useRef<HTMLDivElement>(null);

  const loadHistory = useCallback(async () => {
    if (!user) {
      setMessages([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const res = await authorizedFetch(
        `/api/chat/messages?matchId=${encodeURIComponent(matchSlug)}&limit=50`,
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        setErrorBanner({
          tone: 'error',
          text: body.error?.message || `Unable to load chat history (HTTP ${res.status}).`,
        });
        return;
      }

      const data = (await res.json()) as { messages: ChatMessageItem[] };
      setMessages((prev) => mergeUniqueById(data.messages, prev));
      setErrorBanner(null);
    } catch {
      setErrorBanner({ tone: 'error', text: 'Unable to reach chat server.' });
    } finally {
      setLoading(false);
    }
  }, [matchSlug, user]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (!user) return;
    return connectMatchSocket({
      matchSlug,
      onStatusChange: setWsStatus,
      onEvent: (event) => {
        if (event.type === 'chat:message') {
          const payload = event.data as ChatMessageItem;
          if (payload?.id) {
            setMessages((prev) => mergeUniqueById(prev, [payload]));
          }
        } else if (event.type === 'chat:deleted') {
          const payload = event.data as { messageId?: string };
          if (payload?.messageId) {
            setMessages((prev) => prev.filter((m) => m.id !== payload.messageId));
          }
        }
      },
    });
  }, [matchSlug, user]);

  useEffect(() => {
    if (!loading) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, loading]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;

    if (!user) {
      toast.info('Sign in required to send messages');
      return;
    }

    setSending(true);
    setErrorBanner(null);

    try {
      const res = await authorizedFetch('/api/chat/messages', {
        method: 'POST',
        body: JSON.stringify({ matchId: matchSlug, content: trimmed }),
      });

      const body = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string | { message?: string };
        message?: string | ChatMessageItem;
        retryAfterSeconds?: number;
      };

      if (res.status === 422) {
        const msg =
          typeof body.message === 'string'
            ? body.message
            : 'Your message violates community guidelines.';
        setErrorBanner({ tone: 'moderation', text: msg });
        toast.error('Message blocked by moderation', { description: msg });
        return;
      }

      if (res.status === 429) {
        const retrySec = body.retryAfterSeconds ?? 10;
        const msg = `Rate limit reached (max 5 messages / 10s). Try again in ${retrySec}s.`;
        setErrorBanner({ tone: 'ratelimit', text: msg });
        toast.warning('Slow down', { description: msg });
        return;
      }

      if (!res.ok) {
        const errMsg =
          typeof body.message === 'string'
            ? body.message
            : typeof body.error === 'object' && body.error?.message
              ? body.error.message
              : `Failed to send message (HTTP ${res.status}).`;
        setErrorBanner({ tone: 'error', text: errMsg });
        return;
      }

      if (body.message && typeof body.message === 'object') {
        const created = body.message;
        setMessages((prev) => mergeUniqueById(prev, [created]));
      }
      setDraft('');
    } catch {
      setErrorBanner({ tone: 'error', text: 'Network error while sending message.' });
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101622] ${
        compact ? 'h-[480px]' : 'h-[620px]'
      }`}
    >
      {/* Room Header */}
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="truncate font-display text-sm font-semibold text-[#F5F7FA]">
              Fan Chat · {matchLabel}
            </h3>
            {user && wsStatus === 'open' ? (
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#39D98A] animate-live-pulse" />
            ) : null}
          </div>
          <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#667085]">
            <Users className="h-3 w-3" />
            <span>
              {user
                ? wsStatus === 'open'
                  ? 'Live room · AI moderated · max 5 / 10s'
                  : 'Reconnecting to live chat...'
                : 'Sign in required to join live chat'}
            </span>
          </p>
        </div>
        <Badge variant={user && wsStatus === 'open' ? 'green' : 'neutral'}>
          {user ? (wsStatus === 'open' ? 'Live' : 'Syncing') : 'Auth Required'}
        </Badge>
      </div>

      {/* Messages Stream */}
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 kb-scroll">
        {!user ? (
          <EmptyState
            icon={<MessageSquare className="h-5 w-5" />}
            title="Sign in to join Fan Chat"
            description="Live fan chat requires an authenticated Supabase session for rate limiting and AI moderation."
            action={
              <Link
                to="/login"
                className="inline-flex h-9 items-center rounded-xl bg-[#C7F464] px-4 text-xs font-semibold text-[#080B12] hover:bg-[#d4fa7d]"
              >
                Sign in
              </Link>
            }
          />
        ) : loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-xl bg-white/[0.05]" />
            ))}
          </div>
        ) : messages.length === 0 ? (
          <EmptyState
            icon={<MessageSquare className="h-5 w-5" />}
            title="Start the conversation"
            description="No messages in this match room yet. Share your reaction below!"
          />
        ) : (
          messages.map((msg) => {
            const isSelf = Boolean(user && msg.user.id === user.id);
            const accent = colorForUsername(msg.user.username);
            const timeLabel = new Date(msg.createdAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <div
                key={msg.id}
                className={`animate-fade-up flex items-start gap-2.5 ${
                  isSelf ? 'rounded-xl border border-[#C7F464]/20 bg-[#C7F464]/[0.06] p-2.5' : ''
                }`}
              >
                <div
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-[#0B101A] text-[10px] font-bold text-[#F5F7FA]"
                  style={{ borderColor: `${accent}70` }}
                >
                  {initialsForUsername(msg.user.username)}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`text-xs font-semibold ${
                        isSelf ? 'text-[#C7F464]' : 'text-[#F5F7FA]'
                      }`}
                    >
                      @{msg.user.username}
                    </span>
                    <span className="text-[10px] text-[#667085] tabular-nums">{timeLabel}</span>
                  </div>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-[#CBD5E1]">{msg.content}</p>
                </div>
              </div>
            );
          })
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Moderation / Rate-Limit Feedback Banner */}
      {errorBanner ? (
        <div
          role="alert"
          className={`mx-3 mb-2 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
            errorBanner.tone === 'ratelimit'
              ? 'border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#FCD34D]'
              : 'border-[#FF5C68]/40 bg-[#FF5C68]/10 text-[#FF7A84]'
          }`}
        >
          {errorBanner.tone === 'moderation' ? (
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          )}
          <span>{errorBanner.text}</span>
        </div>
      ) : null}

      {/* Input Area */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="border-t border-white/[0.08] bg-[#0B101A]/90 p-3"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={500}
            disabled={!user || sending}
            placeholder={user ? 'Share a quick reaction...' : 'Sign in to chat...'}
            aria-label="Chat message"
            className="h-10 flex-1 rounded-xl border border-white/10 bg-[#101622] px-3.5 text-sm text-[#F5F7FA] placeholder-[#667085] focus:border-[#C7F464]/50 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!user || !draft.trim() || sending}
            aria-label="Send message"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C7F464] text-[#080B12] transition-all hover:bg-[#d4fa7d] active:scale-95 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
