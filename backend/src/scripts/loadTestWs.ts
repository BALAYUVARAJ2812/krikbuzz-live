import http from 'node:http';
import { WebSocket } from 'ws';
import { computeInningsScoreboard, type DeliveryRecord } from '../services/cricketScoring';
import { wsHub, type WsEnvelope } from '../services/wsHub';

const TOTAL_CLIENTS = 50;
const RECONNECT_COUNT = 10;
const MATCH_SLUG = 'demo';

interface ClientTracker {
  id: number;
  receivedSeqs: number[];
  latenciesMs: number[];
  duplicates: number;
  outOfOrder: number;
  lastSeq: number;
  replayedCount: number;
  scoreUpdates: number;
  connected: boolean;
  error?: string;
}

function parseArg(prefix: string): string | undefined {
  return process.argv.find((a) => a.startsWith(prefix))?.slice(prefix.length);
}

async function openClient(
  url: string,
  tracker: ClientTracker,
  seen: Set<number>,
): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const timeout = setTimeout(() => {
      ws.terminate();
      tracker.error = 'connect_timeout';
      reject(new Error(`Client ${tracker.id} connect timeout`));
    }, 5000);

    ws.on('open', () => {
      clearTimeout(timeout);
      tracker.connected = true;
      resolve(ws);
    });

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString()) as WsEnvelope<{ replayed?: boolean; replayedCount?: number }>;
      if (msg.type === 'ball:new' && typeof msg.seq === 'number') {
        if (seen.has(msg.seq)) {
          tracker.duplicates += 1;
          return;
        }
        seen.add(msg.seq);
        if (msg.timestamp && !msg.data?.replayed) {
          const latency = Math.max(0, Date.now() - Date.parse(msg.timestamp));
          if (Number.isFinite(latency)) tracker.latenciesMs.push(latency);
        }
        if (msg.seq < tracker.lastSeq) {
          tracker.outOfOrder += 1;
        }
        tracker.receivedSeqs.push(msg.seq);
        tracker.lastSeq = Math.max(tracker.lastSeq, msg.seq);
        if (msg.data?.replayed) tracker.replayedCount += 1;
      } else if (msg.type === 'score:update') {
        tracker.scoreUpdates += 1;
      }
    });

    ws.on('error', (err) => {
      clearTimeout(timeout);
      tracker.error = err.message;
      reject(err);
    });
  });
}

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const selfTest = process.argv.includes('--self-test');
  const explicitUrl = parseArg('--url=');
  const deliveriesToEmit = Number(parseArg('--balls=') ?? 6);
  const offlineBalls = Number(parseArg('--offline-balls=') ?? 3);

  let selfServer: http.Server | null = null;
  let wsBaseUrl = explicitUrl || `ws://localhost:${process.env.PORT || 4000}/ws`;
  const selfDeliveries: DeliveryRecord[] = [];

  if (selfTest) {
    wsHub.setReplayProvider(async (matchSlug, afterSeq) => {
      if (matchSlug !== MATCH_SLUG) return null;
      const missed = selfDeliveries.filter((d) => d.sequenceNumber > afterSeq);
      const board = computeInningsScoreboard({
        deliveries: selfDeliveries,
        innings: 1,
        battingTeam: 'IND',
        bowlingTeam: 'AUS',
      });
      return {
        missedDeliveries: missed.map((d) => ({ sequenceNumber: d.sequenceNumber, payload: d })),
        latestScoreboard: board,
        latestSequence: selfDeliveries.length,
        status: board.status,
      };
    });

    selfServer = http.createServer();
    wsHub.attach(selfServer);
    await new Promise<void>((resolve) => selfServer!.listen(0, '127.0.0.1', resolve));
    const addr = selfServer.address();
    if (!addr || typeof addr === 'string') throw new Error('Failed to bind ephemeral self-test server');
    wsBaseUrl = `ws://127.0.0.1:${addr.port}/ws`;
    console.log(`[load-test] Running self-test against ephemeral ${wsBaseUrl} (${TOTAL_CLIENTS} clients)`);
  } else {
    console.log(`[load-test] Connecting ${TOTAL_CLIENTS} clients to ${wsBaseUrl}?match=${MATCH_SLUG}`);
  }

  const trackers: ClientTracker[] = [];
  const seenSets: Set<number>[] = [];
  const sockets: WebSocket[] = [];
  let connectFailures = 0;

  const connectResults = await Promise.allSettled(
    Array.from({ length: TOTAL_CLIENTS }, async (_, idx) => {
      const tracker: ClientTracker = {
        id: idx + 1,
        receivedSeqs: [],
        latenciesMs: [],
        duplicates: 0,
        outOfOrder: 0,
        lastSeq: 0,
        replayedCount: 0,
        scoreUpdates: 0,
        connected: false,
      };
      const seen = new Set<number>();
      trackers[idx] = tracker;
      seenSets[idx] = seen;
      const ws = await openClient(`${wsBaseUrl}?match=${MATCH_SLUG}`, tracker, seen);
      sockets[idx] = ws;
    }),
  );

  for (const r of connectResults) {
    if (r.status === 'rejected') connectFailures += 1;
  }

  const emitSyntheticBall = (seq: number) => {
    const isWide = seq % 5 === 0;
    const rec: DeliveryRecord = {
      sequenceNumber: seq,
      innings: 1,
      overNumber: Math.floor((seq - 1) / 6),
      ballNumber: ((seq - 1) % 6) + 1,
      batterName: 'R. Verma',
      bowlerName: 'M. Starc',
      runsBatter: isWide ? 0 : seq % 4 === 0 ? 4 : 1,
      runsExtras: isWide ? 1 : 0,
      extraType: isWide ? 'wide' : null,
      isLegal: !isWide,
      isWicket: false,
      wicketType: null,
      commentary: `Ball seq=${seq}`,
    };
    selfDeliveries.push(rec);
    const board = computeInningsScoreboard({
      deliveries: selfDeliveries,
      innings: 1,
      battingTeam: 'IND',
      bowlingTeam: 'AUS',
    });
    wsHub.broadcastToMatch(MATCH_SLUG, 'ball:new', { ball: rec, replayed: false }, seq);
    wsHub.broadcastToMatch(MATCH_SLUG, 'score:update', { scoreboard: board, status: board.status }, seq);
  };

  let expectedMaxSeq = 0;

  if (selfTest) {
    // Phase A: Live deliveries to all 50 clients
    for (let i = 1; i <= deliveriesToEmit; i++) {
      expectedMaxSeq += 1;
      emitSyntheticBall(expectedMaxSeq);
      await sleep(30);
    }

    // Phase B: Disconnect 10 clients, emit missed deliveries, then reconnect with lastSeq
    const disconnectedIndices = Array.from({ length: RECONNECT_COUNT }, (_, i) => i);
    for (const idx of disconnectedIndices) {
      sockets[idx]?.close();
    }
    await sleep(100);

    for (let j = 1; j <= offlineBalls; j++) {
      expectedMaxSeq += 1;
      emitSyntheticBall(expectedMaxSeq);
      await sleep(30);
    }

    // Reconnect those 10 clients requesting replay from their lastSeq
    await Promise.all(
      disconnectedIndices.map(async (idx) => {
        const tracker = trackers[idx]!;
        const ws = await openClient(
          `${wsBaseUrl}?match=${MATCH_SLUG}&lastSeq=${tracker.lastSeq}`,
          tracker,
          seenSets[idx]!,
        );
        sockets[idx] = ws;
      }),
    );

    await sleep(150);

    // Phase C: One more live delivery after replay to verify stream continuation
    expectedMaxSeq += 1;
    emitSyntheticBall(expectedMaxSeq);
    await sleep(150);
  } else {
    console.log('[load-test] Observing live deliveries for 15 seconds...');
    await sleep(15_000);
    expectedMaxSeq = Math.max(0, ...trackers.map((t) => t.lastSeq));
  }

  // Close all sockets cleanly
  for (const ws of sockets) {
    if (ws && ws.readyState === WebSocket.OPEN) ws.close();
  }
  if (selfServer) {
    wsHub.close();
    await new Promise<void>((resolve) => selfServer!.close(() => resolve()));
  }

  // Aggregate metrics
  const totalDuplicates = trackers.reduce((s, t) => s + t.duplicates, 0);
  const totalOutOfOrder = trackers.reduce((s, t) => s + t.outOfOrder, 0);
  const missingCounts = trackers.map((t) => Math.max(0, expectedMaxSeq - t.receivedSeqs.length));
  const totalMissing = missingCounts.reduce((s, n) => s + n, 0);
  const reconnectedClients = trackers.slice(0, RECONNECT_COUNT);
  const totalReplayed = reconnectedClients.reduce((s, t) => s + t.replayedCount, 0);
  const expectedReplayed = selfTest ? RECONNECT_COUNT * offlineBalls : 0;

  const totalExpectedDeliveries = TOTAL_CLIENTS * expectedMaxSeq;
  const totalReceivedDeliveries = trackers.reduce((s, t) => s + t.receivedSeqs.length, 0);
  const deliverySuccessRate =
    totalExpectedDeliveries > 0
      ? Number(((totalReceivedDeliveries / totalExpectedDeliveries) * 100).toFixed(2))
      : 100;
  const allLatencies = trackers.flatMap((t) => t.latenciesMs);
  const avgLatencyMs =
    allLatencies.length > 0
      ? Number((allLatencies.reduce((a, b) => a + b, 0) / allLatencies.length).toFixed(2))
      : 0;

  const passed =
    connectFailures === 0 &&
    totalDuplicates === 0 &&
    totalOutOfOrder === 0 &&
    totalMissing === 0 &&
    (!selfTest || totalReplayed === expectedReplayed);

  console.log('\n=== 50-CLIENT WEBSOCKET LOAD TEST REPORT ===');
  console.log(`Mode:                ${selfTest ? 'self-test (in-process hub + replay)' : 'live server'}`);
  console.log(`Clients:             ${TOTAL_CLIENTS}`);
  console.log(`Successful connects: ${TOTAL_CLIENTS - connectFailures}`);
  console.log(`Connection failures: ${connectFailures}`);
  console.log(`Expected max seq:    ${expectedMaxSeq}`);
  console.log(`Delivery success:    ${deliverySuccessRate}% (${totalReceivedDeliveries}/${totalExpectedDeliveries})`);
  console.log(`Avg delivery latency:${avgLatencyMs} ms`);
  console.log(`Total missing balls: ${totalMissing}`);
  console.log(`Total duplicates:    ${totalDuplicates}`);
  console.log(`Out-of-order events: ${totalOutOfOrder}`);
  if (selfTest) {
    console.log(`Reconnected clients: ${RECONNECT_COUNT}`);
    console.log(`Replayed deliveries: ${totalReplayed} / ${expectedReplayed}`);
  }
  console.log(`Overall result:      ${passed ? 'PASS' : 'FAIL'}`);

  process.exit(passed ? 0 : 1);
}

main().catch((err) => {
  console.error('[load-test] Fatal error:', err);
  process.exit(1);
});
