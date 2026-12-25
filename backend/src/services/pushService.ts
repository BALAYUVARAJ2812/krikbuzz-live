import webpush from 'web-push';
import { env } from '../config/env';
import { getDatabasePool, isDatabaseConfigured } from '../db/pool';
import type { PersistedBall, PersistedMatch } from '../db/repository';
import type { ComputedScoreboard } from './cricketScoring';

let vapidConfigured = false;

function ensureVapidConfigured(): boolean {
  if (vapidConfigured) return true;
  if (!env.VAPID_PUBLIC_KEY.trim() || !env.VAPID_PRIVATE_KEY.trim()) {
    return false;
  }
  webpush.setVapidDetails(
    env.VAPID_SUBJECT,
    env.VAPID_PUBLIC_KEY.trim(),
    env.VAPID_PRIVATE_KEY.trim(),
  );
  vapidConfigured = true;
  return true;
}

export function getVapidPublicKey(): string | null {
  const pub = env.VAPID_PUBLIC_KEY.trim();
  return pub.length > 0 ? pub : null;
}

export async function savePushSubscription(params: {
  userId?: string | null;
  matchSlug: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}): Promise<void> {
  if (!isDatabaseConfigured()) return;
  await getDatabasePool().query(
    `INSERT INTO public.push_subscriptions (user_id, match_slug, endpoint, p256dh, auth, updated_at)
     VALUES ($1, $2, $3, $4, $5, NOW())
     ON CONFLICT (endpoint)
     DO UPDATE SET
       user_id = COALESCE(EXCLUDED.user_id, public.push_subscriptions.user_id),
       match_slug = EXCLUDED.match_slug,
       p256dh = EXCLUDED.p256dh,
       auth = EXCLUDED.auth,
       updated_at = NOW()`,
    [params.userId ?? null, params.matchSlug, params.endpoint, params.p256dh, params.auth],
  );
}

export async function removePushSubscription(endpoint: string): Promise<void> {
  if (!isDatabaseConfigured()) return;
  await getDatabasePool().query(
    'DELETE FROM public.push_subscriptions WHERE endpoint = $1',
    [endpoint],
  );
}

export interface WicketPushPayload {
  type: 'wicket';
  title: string;
  body: string;
  url: string;
  tag: string;
  matchSlug: string;
  sequenceNumber: number;
}

/**
 * Builds the notification payload strictly for wicket deliveries.
 */
export function buildWicketPushPayload(params: {
  match: PersistedMatch;
  ball: PersistedBall;
  scoreboard: ComputedScoreboard;
}): WicketPushPayload | null {
  if (!params.ball.is_wicket) return null;

  const { match, ball, scoreboard } = params;
  const overBall = `${ball.over_number}.${ball.ball_number}`;
  const dismissal = ball.wicket_type ? ` (${ball.wicket_type})` : '';

  return {
    type: 'wicket',
    title: `WICKET! ${match.team_home} vs ${match.team_away}`,
    body: `${ball.batter_name} out${dismissal} · ${scoreboard.battingTeam} ${scoreboard.totalRuns}/${scoreboard.wickets} (${scoreboard.overs} ov, ball ${overBall})`,
    url: match.slug === 'demo' ? '/matches/ind-vs-aus-3rd-t20i' : `/matches/${match.slug}`,
    tag: `wicket-${match.slug}-${ball.sequence_number}`,
    matchSlug: match.slug,
    sequenceNumber: ball.sequence_number,
  };
}

/**
 * Sends Web Push notifications ONLY when `ball.is_wicket === true`.
 * Deduplicates per `(match_id, sequence_number)` in PostgreSQL so no duplicate alerts fire.
 */
export async function sendWicketPushNotification(params: {
  match: PersistedMatch;
  ball: PersistedBall;
  scoreboard: ComputedScoreboard;
}): Promise<{ sent: number; skippedDuplicate: boolean }> {
  const payload = buildWicketPushPayload(params);
  if (!payload) {
    return { sent: 0, skippedDuplicate: false };
  }

  if (!isDatabaseConfigured() || !ensureVapidConfigured()) {
    return { sent: 0, skippedDuplicate: false };
  }

  const pool = getDatabasePool();

  // Deduplicate wicket notification in DB
  const dedup = await pool.query(
    `INSERT INTO public.wicket_notification_log (match_id, sequence_number)
     VALUES ($1, $2)
     ON CONFLICT (match_id, sequence_number) DO NOTHING
     RETURNING id`,
    [params.match.id, params.ball.sequence_number],
  );

  if (!dedup.rows[0]) {
    return { sent: 0, skippedDuplicate: true };
  }

  const subsRes = await pool.query<{
    endpoint: string;
    p256dh: string;
    auth: string;
  }>(
    `SELECT endpoint, p256dh, auth
     FROM public.push_subscriptions
     WHERE match_slug = $1 OR match_slug = 'all'`,
    [params.match.slug],
  );

  if (subsRes.rows.length === 0) {
    return { sent: 0, skippedDuplicate: false };
  }

  const serialized = JSON.stringify(payload);
  let sent = 0;

  await Promise.all(
    subsRes.rows.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          serialized,
        );
        sent += 1;
      } catch (err) {
        const statusCode = (err as { statusCode?: number }).statusCode;
        // Clean up expired or revoked browser push subscriptions
        if (statusCode === 404 || statusCode === 410) {
          await removePushSubscription(sub.endpoint);
        }
      }
    }),
  );

  return { sent, skippedDuplicate: false };
}
