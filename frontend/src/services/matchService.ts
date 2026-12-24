import {
  DEMO_CHAT_MESSAGES,
  DEMO_FEATURED_MATCH,
  DEMO_LEADERBOARD,
  DEMO_MATCH_SUMMARIES,
  generateDemoAssistantReply,
} from '../data/mockMatches';
import { fetchBackendHealth, type HealthResponse } from '../lib/api';
import type {
  AssistantMessage,
  FanChatMessage,
  LeaderboardEntry,
  MatchDetail,
  MatchSummary,
} from '../types/cricket';

/**
 * Replaceable service adapter layer.
 * - Real backend integration: `/api/v1/health` (from Phase 1).
 * - Demo adapters: return structured sample data matching Phase 1 DB contracts
 *   until live REST/WebSocket/AI endpoints are implemented in Phase 3+.
 */
export const matchService = {
  async getSystemHealth(signal?: AbortSignal): Promise<HealthResponse> {
    return fetchBackendHealth(signal);
  },

  async listMatches(): Promise<MatchSummary[]> {
    return Promise.resolve(DEMO_MATCH_SUMMARIES);
  },

  async getMatchBySlug(slug?: string): Promise<MatchDetail | null> {
    if (!slug || slug === DEMO_FEATURED_MATCH.slug) {
      return Promise.resolve(DEMO_FEATURED_MATCH);
    }

    const summary = DEMO_MATCH_SUMMARIES.find((item) => item.slug === slug);
    if (!summary) return Promise.resolve(null);

    // Return a realistic detail shell derived from the featured match shape
    return Promise.resolve({
      ...DEMO_FEATURED_MATCH,
      id: summary.id,
      slug: summary.slug,
      tournament: summary.tournament,
      matchNumber: summary.matchNumber,
      format: summary.format,
      status: summary.status,
      statusLine: summary.statusLine,
      venue: summary.venue.split(',')[0] ?? summary.venue,
      city: summary.venue.split(',')[1]?.trim() ?? '',
      dateTimeLabel: summary.dateTimeLabel,
      homeTeam: summary.homeTeam,
      awayTeam: summary.awayTeam,
      battingTeamCode: summary.homeTeam.code,
      currentScore: summary.homeTeam.score ?? '0/0',
      overs: summary.homeTeam.overs ?? '0.0',
      runRate: summary.runRate ?? 0,
      requiredRunRate: summary.requiredRunRate,
      isFeatured: false,
    });
  },

  async getLeaderboard(): Promise<LeaderboardEntry[]> {
    return Promise.resolve(DEMO_LEADERBOARD);
  },

  async getInitialChatMessages(matchSlug: string): Promise<FanChatMessage[]> {
    const filtered = DEMO_CHAT_MESSAGES.filter((msg) => msg.matchSlug === matchSlug);
    return Promise.resolve(filtered.length > 0 ? filtered : DEMO_CHAT_MESSAGES);
  },

  async askMatchAssistant(question: string, match: MatchDetail): Promise<AssistantMessage> {
    await new Promise((resolve) => setTimeout(resolve, 650));
    const reply = generateDemoAssistantReply(question, match);
    return {
      id: `ai-${Date.now()}`,
      role: 'assistant',
      content: reply.content,
      metricStrip: reply.metricStrip,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isDemoReply: true,
    };
  },
};
