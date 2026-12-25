import { isLegalDelivery, type DeliveryRecord } from './cricketScoring';

export interface PredictionScoringConfig {
  exactRunsBonus: number;
  withinOneRunPoints: number;
  withinTwoRunsPoints: number;
  withinThreeRunsPoints: number;
  wicketCallBonus: number;
  correctRunTolerance: number;
}

/**
 * Documented, configurable baseline prediction scoring formula:
 * - Exact runs match: +100 pts
 * - Off by 1 run:     +60 pts
 * - Off by 2 runs:    +35 pts
 * - Off by 3 runs:    +15 pts
 * - Off by 4+ runs:   +0 pts
 * - Accurate wicket call (predictedWicket === (actualWickets > 0)): +40 bonus pts
 * - Marked `isCorrect = true` when |predictedRuns - actualRuns| <= 2
 */
export const DEFAULT_SCORING_CONFIG: PredictionScoringConfig = {
  exactRunsBonus: 100,
  withinOneRunPoints: 60,
  withinTwoRunsPoints: 35,
  withinThreeRunsPoints: 15,
  wicketCallBonus: 40,
  correctRunTolerance: 2,
};

export interface ActualOverResult {
  innings: number;
  overNumber: number;
  actualRuns: number;
  actualWickets: number;
  legalBalls: number;
  isComplete: boolean;
}

export interface ScoredPredictionResult {
  pointsAwarded: number;
  isCorrect: boolean;
  outcome: 'won' | 'lost';
  runDifference: number;
  wicketCallCorrect: boolean;
}

/**
 * Calculates the actual over summary strictly from committed Phase 4 deliveries.
 * Wides and no-balls add runs to `actualRuns` without incrementing `legalBalls`.
 */
export function computeActualOverResult(
  deliveries: DeliveryRecord[],
  innings: number,
  overNumber: number,
): ActualOverResult {
  const overBalls = deliveries.filter(
    (d) => d.innings === innings && d.overNumber === overNumber,
  );

  let actualRuns = 0;
  let actualWickets = 0;
  let legalBalls = 0;

  for (const ball of overBalls) {
    actualRuns += ball.runsBatter + ball.runsExtras;
    if (isLegalDelivery(ball.extraType)) {
      legalBalls += 1;
    }
    if (ball.isWicket) {
      actualWickets += 1;
    }
  }

  return {
    innings,
    overNumber,
    actualRuns,
    actualWickets,
    legalBalls,
    isComplete: legalBalls >= 6,
  };
}

/**
 * Pure scoring function — compares a single user prediction against the actual over result.
 */
export function scoreOverPrediction(
  prediction: { predictedRuns: number; predictedWicket: boolean },
  actual: { actualRuns: number; actualWickets: number },
  config: PredictionScoringConfig = DEFAULT_SCORING_CONFIG,
): ScoredPredictionResult {
  const runDifference = Math.abs(prediction.predictedRuns - actual.actualRuns);
  let points = 0;

  if (runDifference === 0) points += config.exactRunsBonus;
  else if (runDifference === 1) points += config.withinOneRunPoints;
  else if (runDifference === 2) points += config.withinTwoRunsPoints;
  else if (runDifference === 3) points += config.withinThreeRunsPoints;

  const actualHadWicket = actual.actualWickets > 0;
  const wicketCallCorrect = prediction.predictedWicket === actualHadWicket;
  if (wicketCallCorrect) {
    points += config.wicketCallBonus;
  }

  const isCorrect = runDifference <= config.correctRunTolerance;
  return {
    pointsAwarded: points,
    isCorrect,
    outcome: isCorrect ? 'won' : 'lost',
    runDifference,
    wicketCallCorrect,
  };
}
