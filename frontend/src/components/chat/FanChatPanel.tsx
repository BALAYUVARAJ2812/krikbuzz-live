import { MessageSquare, Send, Users } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { matchService } from '../../services/matchService';
import type { FanChatMessage } from '../../types/cricket';
import { Badge } from '../ui/Badge';
import { EmptyState } from '../ui/EmptyState';

interface FanChatPanelProps {
  matchSlug: string;
  matchLabel: string;
  compact?: boolean;
}

export function FanChatPanel({ matchSlug, matchLabel, compact = false }: FanChatPanelProps) {
  const [messages, setMessages] = useState<FanChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void matchService.getInitialChatMessages(matchSlug).then((data) => {
      if (!active) return;
      setMessages(data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [matchSlug]);

  useEffect(() => {
    if (!loading) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, loading]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;

    const newMessage: FanChatMessage = {
      id: `local-${Date.now()}`,
      matchSlug,
      username: 'guest_fan',
      avatarInitials: 'GF',
      accentHex: '#C7F464',
      body: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isSelf: true,
    };

    setMessages((prev) => [...prev, newMessage]);
    setDraft('');
    toast.info('Posted locally (demo room)', {
      description: 'WebSocket chat broadcast connects in a future phase.',
    });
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
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#39D98A] animate-live-pulse" />
          </div>
          <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#667085]">
            <Users className="h-3 w-3" />
            <span>1,248 watching · local demo mode</span>
          </p>
        </div>
        <Badge variant="demo">Demo</Badge>
      </div>

      {/* Messages Stream */}
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 kb-scroll">
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-xl bg-white/[0.05]" />
            ))}
          </div>
        ) : messages.length === 0 ? (
          <EmptyState
            icon={<MessageSquare className="h-5 w-5" />}
            title="Start the conversation"
            description="No messages in this match room yet."
          />
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`animate-fade-up flex items-start gap-2.5 ${
                msg.isSelf ? 'rounded-xl bg-[#C7F464]/[0.06] p-2.5 border border-[#C7F464]/20' : ''
              }`}
            >
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-[#0B101A] text-[10px] font-bold text-[#F5F7FA]"
                style={{ borderColor: `${msg.accentHex}70` }}
              >
                {msg.avatarInitials}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`text-xs font-semibold ${
                      msg.isSelf ? 'text-[#C7F464]' : 'text-[#F5F7FA]'
                    }`}
                  >
                    @{msg.username}
                  </span>
                  {msg.tag ? (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wide uppercase ${
                        msg.tag === 'MOD'
                          ? 'bg-[#F59E0B]/15 text-[#FBBF24]'
                          : 'bg-[#39D98A]/15 text-[#39D98A]'
                      }`}
                    >
                      {msg.tag}
                    </span>
                  ) : null}
                  <span className="text-[10px] text-[#667085] tabular-nums">{msg.timestamp}</span>
                </div>
                <p className="mt-0.5 text-[13px] leading-relaxed text-[#CBD5E1]">{msg.body}</p>
              </div>
            </div>
          ))
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Input Area */}
      <form onSubmit={handleSubmit} className="border-t border-white/[0.08] bg-[#0B101A]/90 p-3">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={500}
            placeholder="Share a quick reaction..."
            aria-label="Chat message"
            className="h-10 flex-1 rounded-xl border border-white/10 bg-[#101622] px-3.5 text-sm text-[#F5F7FA] placeholder-[#667085] focus:border-[#C7F464]/50 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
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
