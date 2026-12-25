import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import '../config/env';
import { getDatabasePool } from '../db/pool';
import {
  ensureDemoMatch,
  resetDemoMatch,
  saveBallCommentary,
} from '../db/repository';
import { ballSimulator } from '../services/ballSimulator';

const BASE_URL = `http://localhost:${process.env.PORT || 4000}`;
const WS_URL = `ws://localhost:${process.env.PORT || 4000}/ws`;

async function run() {
  const pool = getDatabasePool();
  const demoMatch = await ensureDemoMatch();

  // Start clean for deterministic demo verification
  await resetDemoMatch(demoMatch.id);

  // Connect WS client to observe ball:new AND commentary:new
  const wsEvents: Array<{ type: string; seq?: number; data: unknown }> = [];
  const ws = new WebSocket(`${WS_URL}?match=demo`);
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('WS connect timeout')), 4000);
    ws.on('open', () => {
      clearTimeout(t);
      resolve();
    });
    ws.on('message', (raw) => {
      wsEvents.push(JSON.parse(raw.toString()) as { type: string; seq?: number; data: unknown });
    });
  });

  try {
    // 1. Trigger 3 simulated deliveries directly (persists in PostgreSQL + non-blocking Gemini commentary)
    const committedBalls = [];
    for (let i = 0; i < 3; i += 1) {
      const res = await ballSimulator.tick();
      assert.ok(res, `Ball ${i + 1} must commit`);
      committedBalls.push(res!);
    }

    // Poll briefly (up to 15s) for async non-blocking Gemini commentary to persist in PostgreSQL
    let commentaryRows: Array<{
      id: string;
      ball_id: string;
      sequence_number: number;
      commentary_text: string;
    }> = [];
    for (let attempt = 0; attempt < 15; attempt += 1) {
      const apiRes = await fetch(`${BASE_URL}/api/ai/commentary/demo?limit=10`);
      assert.equal(apiRes.status, 200);
      const body = (await apiRes.json()) as { commentary: typeof commentaryRows };
      commentaryRows = body.commentary;
      if (commentaryRows.length >= 3) break;
      await new Promise((r) => setTimeout(r, 1000));
    }

    assert.ok(commentaryRows.length >= 1, 'At least 1 AI commentary row must be persisted in PostgreSQL');
    assert.ok(commentaryRows[0]!.commentary_text.length > 5, 'Commentary text must be non-empty');

    // 2. Duplicate commentary prevention (ON CONFLICT DO NOTHING)
    const dupInsert = await saveBallCommentary({
      matchId: demoMatch.id,
      ballId: committedBalls[0]!.ball.id,
      sequenceNumber: committedBalls[0]!.ball.sequence_number,
      commentaryText: 'Duplicate should be ignored',
      modelName: 'gemini-2.5-flash',
    });
    assert.equal(dupInsert, null, 'Duplicate commentary for same ball must be prevented');

    // 3. Ask the Match: grounded DB answer
    const askGrounded = await fetch(`${BASE_URL}/api/ai/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        matchId: 'demo',
        question: 'What is the current score and run rate?',
      }),
    });
    assert.equal(askGrounded.status, 200);
    const groundedBody = (await askGrounded.json()) as {
      success: boolean;
      matchId: string;
      answer: string;
      refused: boolean;
    };
    assert.equal(groundedBody.success, true);
    assert.equal(groundedBody.matchId, 'demo');
    assert.equal(groundedBody.refused, false);
    assert.ok(groundedBody.answer.length > 5);

    // 4. Ask the Match: strict refusal on unanswerable future prediction
    const askFuture = await fetch(`${BASE_URL}/api/ai/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        matchId: 'demo',
        question: 'What will be the final score?',
      }),
    });
    assert.equal(askFuture.status, 200);
    const futureBody = (await askFuture.json()) as { answer: string; refused: boolean };
    assert.equal(futureBody.refused, true, 'Future final score question must be refused');

    // 5. Ask the Match: cannot access another nonexistent match
    const askOther = await fetch(`${BASE_URL}/api/ai/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        matchId: 'other-secret-match',
        question: 'What is the score?',
      }),
    });
    assert.equal(askOther.status, 404, 'Unknown match must return 404');

    // 6. Innings Summary: generate 3 highlights & verify duplicate prevention
    const sumPost1 = await fetch(`${BASE_URL}/api/ai/summary/demo/1`, { method: 'POST' });
    assert.equal(sumPost1.status, 201, 'First innings summary generation must return 201');
    const sumBody1 = (await sumPost1.json()) as {
      summary: { highlights: Array<{ title: string; detail: string }> };
      cached: boolean;
    };
    assert.equal(sumBody1.summary.highlights.length, 3, 'Summary must contain exactly 3 highlights');
    assert.equal(sumBody1.cached, false);

    const sumPost2 = await fetch(`${BASE_URL}/api/ai/summary/demo/1`, { method: 'POST' });
    assert.equal(sumPost2.status, 200, 'Second summary call must return cached 200 without duplicate');
    const sumBody2 = (await sumPost2.json()) as { cached: boolean };
    assert.equal(sumBody2.cached, true);

    const sumGet = await fetch(`${BASE_URL}/api/ai/summary/demo/1`);
    assert.equal(sumGet.status, 200);

    console.log('PHASE_7_AI_TESTS: ALL PASSED', JSON.stringify({
      commentaryPersisted: commentaryRows.length,
      sampleCommentary: commentaryRows[0]?.commentary_text,
      groundedAnswer: groundedBody.answer,
      refusedAnswer: futureBody.answer,
      summaryHighlights: sumBody1.summary.highlights.length,
    }));
  } finally {
    ws.close();
    await resetDemoMatch(demoMatch.id);
    await pool.query('DELETE FROM public.innings_summaries WHERE match_id = $1', [demoMatch.id]);
    await pool.query('DELETE FROM public.match_qa_history WHERE match_id = $1', [demoMatch.id]);
    await pool.end();
  }
}

run().catch((err) => {
  console.error('PHASE_7_AI_TEST_FAILED:', err);
  process.exit(1);
});
