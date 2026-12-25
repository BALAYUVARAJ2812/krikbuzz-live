import { Radio, Send, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { authorizedFetch } from '../../lib/realtime';
import type { AssistantMessage, MatchDetail } from '../../types/cricket';
import { Badge } from '../ui/Badge';

interface AskMatchPanelProps {
  match: MatchDetail;
  compact?: boolean;
}

const GROUNDED_SUGGESTIONS = [
  'Who is currently batting?',
  'What is the current run rate?',
  'Who has taken the most wickets?',
  'How many boundaries have been scored?',
  'What happened in the previous over?',
  'What will be the final score?',
];

function renderBoldText(text: string) {
  const parts = text.split(/(\*\*.*?\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-[#F5F7FA]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function AskMatchPanel({ match, compact = false }: AskMatchPanelProps) {
  const targetMatchId = match.isFeatured ? 'demo' : match.slug;
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: `Ask anything about **${match.homeTeam.code} vs ${match.awayTeam.code}**. Answers are grounded strictly in live PostgreSQL match data via Gemini.`,
      timestamp: 'Ready',
      isDemoReply: false,
    },
  ]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, thinking]);

  const askQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || thinking) return;

    setError(null);
    const userMsg: AssistantMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: question,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setThinking(true);

    try {
      const res = await authorizedFetch('/api/ai/ask', {
        method: 'POST',
        body: JSON.stringify({ matchId: targetMatchId, question }),
      });

      const body = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        answer?: string;
        refused?: boolean;
        metricStrip?: Array<{ label: string; value: string }>;
        error?: { message?: string };
      };

      if (!res.ok || !body.answer) {
        throw new Error(body.error?.message || `Unable to answer right now (HTTP ${res.status}).`);
      }

      const replyMsg: AssistantMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        content: body.answer,
        metricStrip: body.metricStrip,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isDemoReply: false,
      };
      setMessages((prev) => [...prev, replyMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate response right now.');
    } finally {
      setThinking(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void askQuestion(input);
  };

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101622] ${
        compact ? 'h-[480px]' : 'min-h-[600px] max-h-[720px]'
      }`}
    >
      {/* Assistant Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0B101A]/90 px-4 py-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#C7F464]/15 text-[#C7F464]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="truncate font-display text-sm font-semibold text-[#F5F7FA]">
              Ask the Match
            </h3>
            <p className="flex items-center gap-1.5 text-[11px] text-[#98A2B3]">
              <Radio className="h-3 w-3 text-[#39D98A]" />
              <span className="truncate">
                Grounded DB Context: {targetMatchId}
              </span>
            </p>
          </div>
        </div>
        <Badge variant="green" pulseDot>Gemini AI</Badge>
      </div>

      {/* Conversation Thread */}
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 kb-scroll">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`animate-fade-up flex flex-col ${
              msg.role === 'user' ? 'items-end' : 'items-start'
            }`}
          >
            <div
              className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[85%] ${
                msg.role === 'user'
                  ? 'bg-[#C7F464] font-medium text-[#080B12]'
                  : 'border border-white/[0.08] bg-[#151D2B] text-[#CBD5E1]'
              }`}
            >
              <p>{msg.role === 'user' ? msg.content : renderBoldText(msg.content)}</p>

              {msg.metricStrip && msg.metricStrip.length > 0 ? (
                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/[0.08] pt-2.5">
                  {msg.metricStrip.map((metric) => (
                    <div key={metric.label} className="rounded-lg bg-[#0B101A]/75 px-2.5 py-1.5">
                      <p className="text-[9px] font-semibold tracking-wider text-[#667085] uppercase">
                        {metric.label}
                      </p>
                      <p className="mt-0.5 font-score text-base font-bold text-[#C7F464] tabular-nums">
                        {metric.value}
                      </p>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            <span className="mt-1 px-1 text-[10px] text-[#667085]">
              {msg.role === 'assistant' ? 'Gemini Match Analyst · ' : 'You · '}
              {msg.timestamp}
            </span>
          </div>
        ))}

        {thinking ? (
          <div className="flex items-center gap-1.5 rounded-2xl border border-white/[0.08] bg-[#151D2B] px-4 py-3 w-fit">
            <span className="h-1.5 w-1.5 rounded-full bg-[#C7F464] animate-typing-dot" />
            <span
              className="h-1.5 w-1.5 rounded-full bg-[#C7F464] animate-typing-dot"
              style={{ animationDelay: '0.18s' }}
            />
            <span
              className="h-1.5 w-1.5 rounded-full bg-[#C7F464] animate-typing-dot"
              style={{ animationDelay: '0.36s' }}
            />
            <span className="ml-1.5 text-xs text-[#98A2B3]">Querying match data...</span>
          </div>
        ) : null}

        {error ? (
          <div className="rounded-xl border border-[#FF5C68]/35 bg-[#FF5C68]/10 px-3.5 py-2.5 text-xs text-[#FF7A84]">
            {error}
          </div>
        ) : null}

        <div ref={endRef} />
      </div>

      {/* Suggested Chips + Input */}
      <div className="border-t border-white/[0.08] bg-[#0B101A]/90 p-3">
        <div className="mb-2.5 flex items-center gap-1.5 overflow-x-auto pb-1 kb-scroll">
          {(compact ? GROUNDED_SUGGESTIONS.slice(0, 3) : GROUNDED_SUGGESTIONS).map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => void askQuestion(prompt)}
              disabled={thinking}
              className="shrink-0 rounded-full border border-white/10 bg-[#101622] px-3 py-1.5 text-[11px] font-medium text-[#CBD5E1] transition-colors hover:border-[#C7F464]/40 hover:text-[#C7F464] disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about batters, run rate, wickets..."
            aria-label="Ask the match assistant"
            className="h-10 flex-1 rounded-xl border border-white/10 bg-[#101622] px-3.5 text-sm text-[#F5F7FA] placeholder-[#667085] focus:border-[#C7F464]/50 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || thinking}
            aria-label="Send question"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C7F464] text-[#080B12] transition-all hover:bg-[#d4fa7d] active:scale-95 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
