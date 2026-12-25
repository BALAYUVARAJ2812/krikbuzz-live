import assert from 'node:assert/strict';
import { extractBearerToken } from '../middleware/requireAuth';
import { requireRole } from '../middleware/requireRole';
import { classifyLocally, moderateChatMessage } from '../services/aiModeration';
import {
  calculateRunRate,
  computeInningsScoreboard,
  formatDeliveryLabel,
  formatOvers,
  isLegalDelivery,
  type DeliveryRecord,
} from '../services/cricketScoring';
import { computeActualOverResult, scoreOverPrediction } from '../services/predictionScoring';

function runUnitTests() {
  let passed = 0;
  const test = (name: string, fn: () => void) => {
    fn();
    passed += 1;
  };

  // 1. Cricket legality & overs formatting
  test('isLegalDelivery handles wides, no-balls, byes, leg-byes', () => {
    assert.equal(isLegalDelivery('wide'), false);
    assert.equal(isLegalDelivery('no_ball'), false);
    assert.equal(isLegalDelivery('bye'), true);
    assert.equal(isLegalDelivery('leg_bye'), true);
    assert.equal(isLegalDelivery('penalty'), true);
    assert.equal(isLegalDelivery(null), true);
  });

  test('formatOvers & calculateRunRate', () => {
    assert.equal(formatOvers(0), '0.0');
    assert.equal(formatOvers(6), '1.0');
    assert.equal(formatOvers(14), '2.2');
    assert.equal(calculateRunRate(0, 0), 0);
    assert.equal(calculateRunRate(18, 12), 9);
  });

  test('formatDeliveryLabel formats all outcome types', () => {
    assert.equal(formatDeliveryLabel({ runsBatter: 0, runsExtras: 0, extraType: null, isWicket: false }), '0');
    assert.equal(formatDeliveryLabel({ runsBatter: 4, runsExtras: 0, extraType: null, isWicket: false }), '4');
    assert.equal(formatDeliveryLabel({ runsBatter: 6, runsExtras: 0, extraType: null, isWicket: false }), '6');
    assert.equal(formatDeliveryLabel({ runsBatter: 0, runsExtras: 1, extraType: 'wide', isWicket: false }), 'WD');
    assert.equal(formatDeliveryLabel({ runsBatter: 1, runsExtras: 1, extraType: 'no_ball', isWicket: false }), '2NB');
    assert.equal(formatDeliveryLabel({ runsBatter: 0, runsExtras: 2, extraType: 'leg_bye', isWicket: false }), '2LB');
    assert.equal(formatDeliveryLabel({ runsBatter: 0, runsExtras: 0, extraType: null, isWicket: true }), 'W');
  });

  // 2. Centralized scoreboard calculation + edge cases (wides, no-balls, run-out, innings_break)
  test('computeInningsScoreboard calculates runs, wickets, overs, extras, batter & bowler stats', () => {
    const deliveries: DeliveryRecord[] = [
      { sequenceNumber: 1, innings: 1, overNumber: 0, ballNumber: 1, batterName: 'A', bowlerName: 'B', runsBatter: 4, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null },
      { sequenceNumber: 2, innings: 1, overNumber: 0, ballNumber: 2, batterName: 'A', bowlerName: 'B', runsBatter: 0, runsExtras: 1, extraType: 'wide', isLegal: false, isWicket: false, wicketType: null },
      { sequenceNumber: 3, innings: 1, overNumber: 0, ballNumber: 2, batterName: 'A', bowlerName: 'B', runsBatter: 2, runsExtras: 1, extraType: 'no_ball', isLegal: false, isWicket: false, wicketType: null },
      { sequenceNumber: 4, innings: 1, overNumber: 0, ballNumber: 2, batterName: 'A', bowlerName: 'B', runsBatter: 0, runsExtras: 1, extraType: 'bye', isLegal: true, isWicket: false, wicketType: null },
      { sequenceNumber: 5, innings: 1, overNumber: 0, ballNumber: 3, batterName: 'A', bowlerName: 'B', runsBatter: 0, runsExtras: 2, extraType: 'leg_bye', isLegal: true, isWicket: false, wicketType: null },
      { sequenceNumber: 6, innings: 1, overNumber: 0, ballNumber: 4, batterName: 'A', bowlerName: 'B', runsBatter: 0, runsExtras: 0, extraType: null, isLegal: true, isWicket: true, wicketType: 'caught' },
      { sequenceNumber: 7, innings: 1, overNumber: 0, ballNumber: 5, batterName: 'C', bowlerName: 'B', runsBatter: 6, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null },
      { sequenceNumber: 8, innings: 1, overNumber: 0, ballNumber: 6, batterName: 'C', bowlerName: 'B', runsBatter: 0, runsExtras: 0, extraType: null, isLegal: true, isWicket: true, wicketType: 'run_out' },
    ];

    const board = computeInningsScoreboard({
      deliveries,
      innings: 1,
      battingTeam: 'IND',
      bowlingTeam: 'AUS',
      maxBalls: 6,
    });

    assert.equal(board.totalRuns, 17);
    assert.equal(board.legalBalls, 6);
    assert.equal(board.overs, '1.0');
    assert.equal(board.wickets, 2);
    assert.equal(board.status, 'innings_break');
    assert.deepEqual(board.extras, { wides: 1, noBalls: 1, byes: 1, legByes: 2, penalties: 0, total: 5 });

    const batterA = board.batters.find((b) => b.name === 'A')!;
    assert.equal(batterA.runs, 6);
    assert.equal(batterA.balls, 5); // wide excluded, no-ball included
    assert.equal(batterA.isOut, true);

    const bowlerB = board.bowlers.find((bw) => bw.name === 'B')!;
    assert.equal(bowlerB.legalBalls, 6);
    assert.equal(bowlerB.runsConceded, 14); // byes/leg-byes excluded
    assert.equal(bowlerB.wickets, 1); // run_out excluded from bowler wickets
  });

  test('2nd innings chase completion & target calculation', () => {
    const chaseDeliveries: DeliveryRecord[] = [
      { sequenceNumber: 10, innings: 2, overNumber: 0, ballNumber: 1, batterName: 'X', bowlerName: 'Y', runsBatter: 6, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null },
      { sequenceNumber: 11, innings: 2, overNumber: 0, ballNumber: 2, batterName: 'X', bowlerName: 'Y', runsBatter: 4, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null },
    ];
    const board = computeInningsScoreboard({
      deliveries: chaseDeliveries,
      innings: 2,
      battingTeam: 'AUS',
      bowlingTeam: 'IND',
      target: 10,
      maxBalls: 120,
    });
    assert.equal(board.totalRuns, 10);
    assert.equal(board.runsNeeded, 0);
    assert.equal(board.status, 'completed');
    assert.match(board.statusLine, /AUS won by 10 wickets/);
  });

  // 3. Prediction scoring & actual over calculation
  test('predictionScoring awards exact, +/-1, +/-2, +/-3, and wicket bonus accurately', () => {
    const deliveries: DeliveryRecord[] = [
      { sequenceNumber: 1, innings: 1, overNumber: 2, ballNumber: 1, batterName: 'A', bowlerName: 'B', runsBatter: 4, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null },
      { sequenceNumber: 2, innings: 1, overNumber: 2, ballNumber: 2, batterName: 'A', bowlerName: 'B', runsBatter: 0, runsExtras: 1, extraType: 'wide', isLegal: false, isWicket: false, wicketType: null },
      { sequenceNumber: 3, innings: 1, overNumber: 2, ballNumber: 2, batterName: 'A', bowlerName: 'B', runsBatter: 1, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null },
      { sequenceNumber: 4, innings: 1, overNumber: 2, ballNumber: 3, batterName: 'A', bowlerName: 'B', runsBatter: 2, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null },
      { sequenceNumber: 5, innings: 1, overNumber: 2, ballNumber: 4, batterName: 'A', bowlerName: 'B', runsBatter: 0, runsExtras: 0, extraType: null, isLegal: true, isWicket: true, wicketType: 'bowled' },
      { sequenceNumber: 6, innings: 1, overNumber: 2, ballNumber: 5, batterName: 'C', bowlerName: 'B', runsBatter: 0, runsExtras: 1, extraType: 'leg_bye', isLegal: true, isWicket: false, wicketType: null },
      { sequenceNumber: 7, innings: 1, overNumber: 2, ballNumber: 6, batterName: 'C', bowlerName: 'B', runsBatter: 2, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null },
    ];
    const actual = computeActualOverResult(deliveries, 1, 2);
    assert.deepEqual(actual, { innings: 1, overNumber: 2, actualRuns: 11, actualWickets: 1, legalBalls: 6, isComplete: true });
    assert.equal(scoreOverPrediction({ predictedRuns: 11, predictedWicket: true }, actual).pointsAwarded, 140);
    assert.equal(scoreOverPrediction({ predictedRuns: 12, predictedWicket: false }, actual).pointsAwarded, 60);
    assert.equal(scoreOverPrediction({ predictedRuns: 9, predictedWicket: false }, actual).pointsAwarded, 35);
    assert.equal(scoreOverPrediction({ predictedRuns: 14, predictedWicket: false }, actual).pointsAwarded, 15);
    assert.equal(scoreOverPrediction({ predictedRuns: 4, predictedWicket: false }, actual).pointsAwarded, 0);
  });

  // 4. Auth token extraction & RBAC middleware
  test('extractBearerToken & requireRole enforce 401/403', () => {
    assert.equal(extractBearerToken(undefined), null);
    assert.equal(extractBearerToken('Basic abc'), null);
    assert.equal(extractBearerToken('Bearer my-jwt-token'), 'my-jwt-token');

    const checkRole = (role: 'fan' | 'admin' | null, allowed: Array<'fan' | 'admin'>) => {
      let result: unknown = 'ok';
      const mw = requireRole(...allowed);
      mw(
        (role ? { authUser: { id: 'u1', role, username: 'u', displayName: 'U' } } : {}) as never,
        {} as never,
        (err?: unknown) => {
          if (err) result = (err as { statusCode?: number }).statusCode;
        },
      );
      return result;
    };

    assert.equal(checkRole(null, ['admin']), 401);
    assert.equal(checkRole('fan', ['admin']), 403);
    assert.equal(checkRole('admin', ['admin']), 'ok');
    assert.equal(checkRole('fan', ['fan', 'admin']), 'ok');
  });

  // 5. AI moderation local banter vs abuse
  test('classifyLocally allows cricket banter and blocks explicit abuse/threats', () => {
    assert.equal(classifyLocally('He smashed that ball!').decision, 'ALLOW');
    assert.equal(classifyLocally('Terrible shot, drop him!').decision, 'ALLOW');
    assert.equal(classifyLocally('fuck you asshole').decision, 'BLOCK');
  });

  console.log(`UNIT_TESTS_PASSED: ${passed}/${passed}`);
}

async function runAsyncUnitTests() {
  let errCode = 0;
  try {
    await moderateChatMessage('Great shot!', { provider: 'openai', timeoutMs: 200 });
  } catch (err) {
    errCode = (err as { statusCode?: number }).statusCode ?? 0;
  }
  assert.equal(errCode, 503, 'Unavailable AI moderation must fail closed with 503');
  console.log('ASYNC_UNIT_TESTS_PASSED: 1/1');
}

runUnitTests();
void runAsyncUnitTests();
