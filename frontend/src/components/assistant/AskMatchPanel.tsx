import { Mic, MicOff, Radio, Send, Sparkles, Square, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { authorizedFetch } from '../../lib/realtime';
import type { AssistantMessage, MatchDetail } from '../../types/cricket';
import { Badge } from '../ui/Badge';

interface AskMatchPanelProps {
  match: MatchDetail;
  compact?: boolean;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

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
      content: `Ask anything about **${match.homeTeam.code} vs ${match.awayTeam.code}** via text or microphone. Answers are grounded strictly in live PostgreSQL match data via Gemini.`,
      timestamp: 'Ready',
      isDemoReply: false,
    },
  ]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const speechWindow = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  const SpeechCtor =
    typeof window !== 'undefined'
      ? speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition
      : undefined;
  const speechSupported = Boolean(SpeechCtor);
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, thinking]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (ttsSupported) window.speechSynthesis.cancel();
    };
  }, [ttsSupported]);

  const stopSpeaking = () => {
    if (!ttsSupported) return;
    window.speechSynthesis.cancel();
    setSpeakingId(null);
  };

  const speakAnswer = (msgId: string, text: string) => {
    if (!ttsSupported) {
      toast.error('Text-to-speech is not supported in this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.replace(/\*\*/g, ''));
    utterance.rate = 1.02;
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(msgId);
    window.speechSynthesis.speak(utterance);
  };

  const toggleVoiceInput = () => {
    if (!SpeechCtor) {
      toast.error('Voice recognition is not supported in this browser.');
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.lang = 'en-US';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim() ?? '';
        if (transcript) {
          // Place recognized text in input so user can review/edit before submitting
          setInput(transcript);
          toast.success('Voice captured — review or edit before sending.');
        }
      };

      recognition.onerror = (event) => {
        const code = event.error || 'unknown';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          toast.error('Microphone permission denied.');
        } else if (code !== 'aborted') {
          toast.error(`Voice recognition error: ${code}`);
        }
        setListening(false);
      };

      recognition.onend = () => {
        setListening(false);
      };

      recognitionRef.current = recognition;
      setListening(true);
      recognition.start();
    } catch {
      setListening(false);
      toast.error('Unable to start microphone.');
    }
  };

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
              <span className="truncate">Grounded DB Context: {targetMatchId}</span>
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

            <div className="mt-1 flex items-center gap-2 px-1 text-[10px] text-[#667085]">
              <span>
                {msg.role === 'assistant' ? 'Gemini Match Analyst · ' : 'You · '}
                {msg.timestamp}
              </span>
              {msg.role === 'assistant' && ttsSupported ? (
                speakingId === msg.id ? (
                  <button
                    type="button"
                    onClick={stopSpeaking}
                    className="inline-flex items-center gap-1 font-semibold text-[#FF7A84] hover:underline"
                  >
                    <Square className="h-2.5 w-2.5 fill-current" /> Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => speakAnswer(msg.id, msg.content)}
                    className="inline-flex items-center gap-1 font-semibold text-[#C7F464] hover:underline"
                  >
                    <Volume2 className="h-3 w-3" /> Listen
                  </button>
                )
              ) : null}
            </div>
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

      {/* Suggested Chips + Input + Voice Mic */}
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
          <button
            type="button"
            onClick={toggleVoiceInput}
            disabled={!speechSupported || thinking}
            aria-label={listening ? 'Stop voice input' : 'Start voice input'}
            title={
              !speechSupported
                ? 'Speech recognition unsupported in this browser'
                : listening
                  ? 'Listening... click to stop'
                  : 'Speak your question'
            }
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-all disabled:opacity-40 ${
              listening
                ? 'border-[#FF5C68]/60 bg-[#FF5C68]/20 text-[#FF7A84] animate-pulse'
                : 'border-white/10 bg-[#101622] text-[#CBD5E1] hover:border-[#C7F464]/40 hover:text-[#C7F464]'
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              listening ? 'Listening... speak your cricket question' : 'Ask or speak a question...'
            }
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
