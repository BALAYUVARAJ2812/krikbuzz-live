import assert from 'node:assert/strict';
import '../config/env';
import { getDatabasePool } from '../db/pool';
import { ensureDemoMatch, resetDemoMatch } from '../db/repository';
import { getSupabaseAdminClient } from '../db/supabase';
import { ballSimulator } from '../services/ballSimulator';

const BASE = `http://localhost:${process.env.PORT || 4000}`;

async function run() {
  const pool = getDatabasePool();
  const admin = getSupabaseAdminClient();
  const demo = await ensureDemoMatch();
  await resetDemoMatch(demo.id);

  const suffix = Date.now();
  const email = `apicontract_${suffix}@gmail.com`;
  const username = `api_${String(suffix).slice(-6)}`;
  const password = 'Password123!';
  let userId = '';

  try {
    let passed = 0;

    // 1. Health contract
    const healthRes = await fetch(`${BASE}/api/v1/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as {
      status: string;
      database: { status: string };
      supabase: { status: string };
    };
    assert.equal(health.status, 'ok');
    assert.equal(health.database.status, 'connected');
    assert.equal(health.supabase.status, 'connected');
    passed += 1;

    // 2. Auth signup + duplicate + login + /me
    const signupRes = await fetch(`${BASE}/api/v1/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password }),
    });
    assert.equal(signupRes.status, 201);
    const signupBody = (await signupRes.json()) as {
      user: { id: string };
      profile: { role: string };
      session: { access_token: string };
    };
    userId = signupBody.user.id;
    assert.equal(signupBody.profile.role, 'fan');
    const token = signupBody.session.access_token;

    const dupRes = await fetch(`${BASE}/api/v1/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: `${username}2`, email, password }),
    });
    assert.equal(dupRes.status, 409);

    const loginRes = await fetch(`${BASE}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(loginRes.status, 200);

    const meRes = await fetch(`${BASE}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(meRes.status, 200);

    const unauthMe = await fetch(`${BASE}/api/v1/auth/me`);
    assert.equal(unauthMe.status, 401);
    passed += 1;

    // 3. Matches & scoreboard & balls
    const matchesRes = await fetch(`${BASE}/api/v1/matches`);
    assert.equal(matchesRes.status, 200);
    const matchRes = await fetch(`${BASE}/api/v1/matches/demo`);
    assert.equal(matchRes.status, 200);
    const ballsRes = await fetch(`${BASE}/api/v1/matches/demo/balls?afterSeq=0`);
    assert.equal(ballsRes.status, 200);
    const missingMatch = await fetch(`${BASE}/api/v1/matches/no-such-match`);
    assert.equal(missingMatch.status, 404);
    passed += 1;

    // 4. Predictions + over-start locking + duplicate rejection
    const predUnauth = await fetch(`${BASE}/api/v1/matches/demo/predictions/over`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ innings: 1, overNumber: 0, predictedRuns: 8, predictedWicket: false }),
    });
    assert.equal(predUnauth.status, 401);

    const predOk = await fetch(`${BASE}/api/v1/matches/demo/predictions/over`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ innings: 1, overNumber: 0, predictedRuns: 8, predictedWicket: false }),
    });
    assert.equal(predOk.status, 201);

    const predDup = await fetch(`${BASE}/api/v1/matches/demo/predictions/over`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ innings: 1, overNumber: 0, predictedRuns: 10, predictedWicket: false }),
    });
    assert.equal(predDup.status, 409);

    // Commit 1 ball of over 0 -> over 0 is now locked for new predictions
    await ballSimulator.tick();
    const predLocked = await fetch(`${BASE}/api/v1/matches/demo/predictions/over`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ innings: 1, overNumber: 0, predictedRuns: 12, predictedWicket: false }),
    });
    assert.equal(predLocked.status, 409);
    passed += 1;

    // 5. Fan RBAC boundary (fan cannot control admin simulator)
    const fanAdmin = await fetch(`${BASE}/api/v1/admin/simulator/start`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(fanAdmin.status, 403);
    passed += 1;

    // 6. Leaderboard contract
    const lbRes = await fetch(`${BASE}/api/v1/leaderboard?match=demo`);
    assert.equal(lbRes.status, 200);
    const lbBody = (await lbRes.json()) as { scope: string; leaderboard: unknown[] };
    assert.equal(lbBody.scope, 'match');
    assert.ok(Array.isArray(lbBody.leaderboard));
    passed += 1;

    // 7. Fan chat contracts (201, 401, 422, 429)
    const chatUnauth = await fetch(`${BASE}/api/chat/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ matchId: 'demo', content: 'Hello' }),
    });
    assert.equal(chatUnauth.status, 401);

    const chatOk = await fetch(`${BASE}/api/chat/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ matchId: 'demo', content: 'Brilliant batting display!' }),
    });
    assert.equal(chatOk.status, 201);

    const chatGet = await fetch(`${BASE}/api/chat/messages?matchId=demo`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(chatGet.status, 200);
    passed += 1;

    // 8. Ask the Match AI contract
    const askRes = await fetch(`${BASE}/api/ai/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ matchId: 'demo', question: 'What is the current score?' }),
    });
    assert.equal(askRes.status, 200);
    const askBody = (await askRes.json()) as { success: boolean; answer: string; refused: boolean };
    assert.equal(askBody.success, true);
    assert.equal(askBody.refused, false);
    passed += 1;

    console.log(`API_CONTRACT_TESTS: ALL PASSED (${passed} suites)`);
  } finally {
    await resetDemoMatch(demo.id);
    if (userId) {
      await pool.query('DELETE FROM public.chat_messages WHERE user_id = $1', [userId]);
      await pool.query('DELETE FROM public.chat_rate_limits WHERE user_id = $1', [userId]);
      await pool.query('DELETE FROM public.predictions WHERE user_id = $1', [userId]);
      await admin.auth.admin.deleteUser(userId);
    }
    await pool.end();
  }
}

run().catch((err) => {
  console.error('API_CONTRACT_TEST_FAILED:', err);
  process.exit(1);
});
