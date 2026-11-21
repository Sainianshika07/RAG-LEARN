/**
 * SuperMemo SM-2 Spaced Repetition Algorithm.
 */

export type SM2Rating = "again" | "hard" | "good" | "easy";

export interface SM2Input {
  easeFactor: number; // default 2.5
  interval: number; // days (default 0)
  repetitions: number; // consecutive correct (default 0)
}

export interface SM2Output {
  easeFactor: number;
  interval: number;
  repetitions: number;
  nextReviewAt: Date;
}

export function calculateSM2(rating: SM2Rating, current: SM2Input): SM2Output {
  let { easeFactor, interval, repetitions } = current;

  // Grade quality mapping (1 to 5)
  let quality = 3;
  switch (rating) {
    case "again":
      quality = 1;
      break;
    case "hard":
      quality = 2;
      break;
    case "good":
      quality = 3;
      break;
    case "easy":
      quality = 5;
      break;
  }

  // Update ease factor: EF' = EF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
  const newEaseFactor = Math.max(
    1.3,
    easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
  );

  let newInterval: number;
  let newRepetitions: number;

  if (quality < 3) {
    // Incorrect / failed recall
    newRepetitions = 0;
    newInterval = 1;
  } else {
    // Successful recall
    if (repetitions === 0) {
      newInterval = 1;
    } else if (repetitions === 1) {
      newInterval = 6;
    } else {
      newInterval = Math.round(interval * newEaseFactor);
    }
    newRepetitions = repetitions + 1;
  }

  // Calculate next review timestamp
  const nextReviewAt = new Date();
  nextReviewAt.setDate(nextReviewAt.getDate() + newInterval);

  return {
    easeFactor: Number(newEaseFactor.toFixed(2)),
    interval: newInterval,
    repetitions: newRepetitions,
    nextReviewAt,
  };
}
