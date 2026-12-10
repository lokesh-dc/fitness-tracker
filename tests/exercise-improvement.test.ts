import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EXERCISE_IMPROVEMENT_WINDOW_DAYS,
  getExerciseProgressWindow,
  rankExerciseImprovements,
  type ExerciseProgressAgg,
} from "../src/lib/exercise-improvement";

const now = new Date("2026-12-10T00:00:00Z");

function lift(name: string, sessions: [string, number][]): ExerciseProgressAgg {
  return {
    _id: name,
    muscleGroups: ["Chest"],
    sessions: sessions.map(([day, oneRM]) => ({
      date: new Date(day),
      oneRM,
      maxWeight: oneRM - 5,
      totalSets: 3,
    })),
  };
}

test("ranks by gain over the best before the window, even if a later session regresses", () => {
  const rows = rankExerciseImprovements([
    lift("Bench Press", [["2026-10-01", 80], ["2026-11-12", 75], ["2026-11-29", 90], ["2026-12-02", 85]]),
    lift("Incline Press", [["2026-11-01", 40], ["2026-12-04", 47]]),
    lift("Pec Deck", [["2026-11-01", 50], ["2026-12-04", 50]]),
  ], EXERCISE_IMPROVEMENT_WINDOW_DAYS, now);

  assert.deepEqual(rows.map((row) => row.exerciseName), ["Incline Press", "Bench Press"]);
  assert.equal(rows[1].baselineOneRM, 80);
  assert.equal(rows[1].bestOneRM, 90);
  assert.equal(rows[1].deltaKg, 10);
  assert.equal(rows[1].deltaPercent, 12.5);
  assert.equal(rows[1].bestDate, "2026-11-29T00:00:00.000Z");
  assert.equal(rows[1].sessionsInWindow, 2);
  assert.deepEqual(rows[1].dataPoints.map((point) => point.estimatedOneRM), [80, 90, 85]);
});

test("a new exercise needs a later session that beats its first session", () => {
  const rows = rankExerciseImprovements([
    lift("Single session", [["2026-12-06", 34]]),
    lift("Recent gains", [["2026-12-08", 38], ["2026-12-04", 32]]),
    lift("Recent decline", [["2026-12-04", 39], ["2026-12-08", 34]]),
  ], EXERCISE_IMPROVEMENT_WINDOW_DAYS, now);

  assert.deepEqual(rows.map((row) => row.exerciseName), ["Recent gains"]);
  assert.equal(rows[0].baselineOneRM, 32);
  assert.equal(rows[0].sessionsInWindow, 2);
  assert.equal(rows[0].dataPoints.length, 2);
});

test("the shared analytics window includes its starting boundary and excludes future sessions", () => {
  const { prior, recent } = getExerciseProgressWindow(lift("Bench Press", [
    ["2026-11-18", 60],
    ["2026-11-19", 61],
    ["2026-12-10", 62],
    ["2026-12-11", 100],
  ]).sessions, EXERCISE_IMPROVEMENT_WINDOW_DAYS, now);
  assert.deepEqual(prior.map(({ oneRM }) => oneRM), [60]);
  assert.deepEqual(recent.map(({ oneRM }) => oneRM), [61, 62]);
});
