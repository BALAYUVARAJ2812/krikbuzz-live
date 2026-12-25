import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import '../config/env';
import { getDatabasePool } from '../db/pool';
import { getSupabaseAdminClient, getSupabasePublicClient } from '../db/supabase';
import { moderateChatMessage } from '../services/aiModeration';

const BASE_URL = `http://localhost:${process.env.PORT || 4000}`;
const WS_URL = `ws://localhost:${process.env.PORT || 4000}/ws`;

async function createTempUser(suffix: string) {
  const admin = getSupabaseAdminClient();
  const pub = getSupabasePublicClient();
  const email = `phase6_${suffix}_${Date.now()}@example.com`;
  const password = `Pass_${Date.now()}_Secure!`;

  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { username: `p6_${suffix}_${Date.now().toString().slice(-4)}` },
  });
  if (created.error || !created.data.user) {
    throw new Error(`Failed to create temp user: ${created.error?.message}`);
  }

  const signedIn = await pub.auth.signInWithPassword({ email, password });
  if (signedIn.error || !signedIn.data.session) {
    throw new Error(`Failed to sign in temp user: ${signedIn.error?.message}`);
  }

  return {
    id: created.data.user.id,
    email,
    token: signedIn.data.session.access_token,
  };
}

async function run() {
  const admin = getSupabaseAdminClient();
  const pool = getDatabasePool();

  const u1 = await createTempUser('u1');
  const u2 = await createTempUser('u2');

  const u2Events: Array<{ type: string; data: unknown }> = [];
  let ws2: WebSocket | null = null;

  try {
    // 1. Unauthenticated requests rejected with 401
    const unauthPost = await fetch(`${BASE_URL}/api/chat/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ matchId: 'demo', content: 'Great shot!' }),
    });
    assert.equal(unauthPost.status, 401, 'Unauthenticated POST must return 401');

    const unauthGet = await fetch(`${BASE_URL}/api/chat/messages?matchId=demo`);
    assert.equal(unauthGet.status, 401, 'Unauthenticated GET must return 401');

    // 2. Invalid matchId rejected with 404
    const badMatch = await fetch(`${BASE_URL}/api/chat/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${u1.token}`,
      },
      body: JSON.stringify({ matchId: 'nonexistent-match-xyz', content: 'Hello' }),
    });
    assert.equal(badMatch.status, 404, 'Unknown matchId must return 404');

    // 3. Check if GEMINI_API_KEY is configured for live Gemini moderation vs fail-closed 503 check
    const hasGeminiKey = Boolean(
      (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) ||
        (process.env.AI_API_KEY && process.env.AI_API_KEY.trim()),
    );

    if (!hasGeminiKey) {
      const failClosedRes = await fetch(`${BASE_URL}/api/chat/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${u1.token}`,
        },
        body: JSON.stringify({ matchId: 'demo', content: 'Great shot!' }),
      });
      assert.equal(
        failClosedRes.status,
        503,
        'When GEMINI_API_KEY is unset, server must fail closed with HTTP 503',
      );
      console.log(
        'PHASE_6_LIVE_GEMINI_SKIPPED: GEMINI_API_KEY not set in backend/.env (verified fail-closed 503).',
      );
      return;
    }

    // Connect User 2 WebSocket to receive real-time broadcasts
    ws2 = new WebSocket(`${WS_URL}?match=demo&token=${encodeURIComponent(u2.token)}`);
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('WS connect timeout')), 4000);
      ws2!.on('open', () => {
        clearTimeout(t);
        resolve();
      });
      ws2!.on('message', (raw) => {
        u2Events.push(JSON.parse(raw.toString()) as { type: string; data: unknown });
      });
    });

    // 4. Approved message succeeds (201), persists, and broadcasts to User 2
    const approvedRes = await fetch(`${BASE_URL}/api/chat/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${u1.token}`,
      },
      body: JSON.stringify({ matchId: 'demo', content: 'Great shot! What a cover drive!' }),
    });
    assert.equal(approvedRes.status, 201, 'Approved message must return 201');
    const approvedBody = (await approvedRes.json()) as {
      success: boolean;
      message: { id: string; content: string; matchId: string };
    };
    assert.equal(approvedBody.success, true);
    assert.equal(approvedBody.message.matchId, 'demo');

    await new Promise((r) => setTimeout(r, 250));
    const receivedChat = u2Events.find(
      (e) =>
        e.type === 'chat:message' &&
        (e.data as { id?: string })?.id === approvedBody.message.id,
    );
    assert.ok(receivedChat, 'User 2 WebSocket must receive approved chat:message broadcast');

    // 5. Persistence after refresh (GET /api/chat/messages)
    const historyRes = await fetch(`${BASE_URL}/api/chat/messages?matchId=demo&limit=50`, {
      headers: { Authorization: `Bearer ${u2.token}` },
    });
    assert.equal(historyRes.status, 200);
    const historyBody = (await historyRes.json()) as {
      messages: Array<{ id: string; content: string }>;
    };
    assert.ok(
      historyBody.messages.some((m) => m.id === approvedBody.message.id),
      'Persisted message must appear in GET /api/chat/messages',
    );

    // 6. Abusive message blocked with 422, not saved, not broadcast
    const prevEventCount = u2Events.filter((e) => e.type === 'chat:message').length;
    const blockedRes = await fetch(`${BASE_URL}/api/chat/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${u1.token}`,
      },
      body: JSON.stringify({ matchId: 'demo', content: 'fuck you asshole' }),
    });
    assert.equal(blockedRes.status, 422, 'Abusive message must return 422');
    const blockedBody = (await blockedRes.json()) as { success: boolean; error: string };
    assert.equal(blockedBody.success, false);
    assert.equal(blockedBody.error, 'MESSAGE_BLOCKED');

    await new Promise((r) => setTimeout(r, 150));
    assert.equal(
      u2Events.filter((e) => e.type === 'chat:message').length,
      prevEventCount,
      'Blocked message must NEVER be broadcast',
    );

    // 7. Rate limit: clear prior rate-limit timestamps for u1, then send 5 concurrent messages + 6th
    await pool.query('DELETE FROM public.chat_rate_limits WHERE user_id = $1', [u1.id]);

    const burst = await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        fetch(`${BASE_URL}/api/chat/messages`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${u1.token}`,
          },
          body: JSON.stringify({ matchId: 'demo', content: `Concurrent banter #${idx + 1}` }),
        }),
      ),
    );
    for (const r of burst) {
      assert.equal(r.status, 201, 'Each of the 5 concurrent messages in 10s window must succeed');
    }

    const sixthRes = await fetch(`${BASE_URL}/api/chat/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${u1.token}`,
      },
      body: JSON.stringify({ matchId: 'demo', content: 'Sixth message should be limited' }),
    });
    assert.equal(sixthRes.status, 429, '6th message within 10s must return 429');
    assert.ok(sixthRes.headers.get('retry-after'), '429 must include Retry-After header');

    // 8. Simultaneous chat from User 2 succeeds independently
    const u2Post = await fetch(`${BASE_URL}/api/chat/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${u2.token}`,
      },
      body: JSON.stringify({ matchId: 'demo', content: 'User 2 cheering from the stands!' }),
    });
    assert.equal(u2Post.status, 201, 'Second user must not be blocked by User 1 rate limit');

    // 9. AI moderation fail-closed check (503 when external provider unavailable)
    let failClosedStatus = 0;
    try {
      await moderateChatMessage('Great shot!', { provider: 'openai', timeoutMs: 500 });
    } catch (err) {
      failClosedStatus = (err as { statusCode?: number }).statusCode ?? 0;
    }
    assert.equal(failClosedStatus, 503, 'Unavailable AI moderation must fail closed with 503');

    console.log('PHASE_6_INTEGRATION_TESTS: ALL PASSED');
  } finally {
    ws2?.close();
    await pool.query('DELETE FROM public.chat_messages WHERE user_id IN ($1, $2)', [u1.id, u2.id]);
    await pool.query('DELETE FROM public.chat_rate_limits WHERE user_id IN ($1, $2)', [u1.id, u2.id]);
    await admin.auth.admin.deleteUser(u1.id);
    await admin.auth.admin.deleteUser(u2.id);
    await pool.end();
  }
}

run().catch((err) => {
  console.error('PHASE_6_INTEGRATION_TEST_FAILED:', err);
  process.exit(1);
});
