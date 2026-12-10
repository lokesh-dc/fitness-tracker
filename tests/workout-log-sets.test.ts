import assert from "node:assert/strict";
import { test } from "node:test";
import { ObjectId } from "mongodb";
import {
  findWorkoutLogExerciseIndex,
  findWorkoutLogSets,
  workoutExerciseLogFilter,
  type StoredWorkoutLog,
} from "../src/lib/workout-log-sets";

const userId = new ObjectId();
const exerciseId = new ObjectId();
const exercise = { exerciseId: exerciseId.toString(), name: "Bench Press (Barbell)" };

test("history queries match legacy ObjectIds and escaped, case-insensitive exercise names", () => {
  assert.deepEqual(workoutExerciseLogFilter([exercise]), {
    exercises: {
      $elemMatch: {
        $or: [
          { exerciseId: { $in: [exercise.exerciseId, exerciseId] } },
          { name: { $in: [/^\s*Bench Press \(Barbell\)\s*$/i] } },
        ],
        isSkipped: { $ne: true },
        "sets.0": { $exists: true },
      },
    },
  });
});

test("history prefers the matching exercise ID and keeps completed bodyweight sets", () => {
  const log: StoredWorkoutLog = {
    userId,
    date: new Date("2026-12-03"),
    exercises: [
      { name: exercise.name, sets: [{ weight: 30, reps: 8 }] },
      { exerciseId, name: "Old exercise name", sets: [
        { weight: "0", reps: "12", completed: true },
        { weight: "24.5", reps: "6", completed: true },
        { weight: 100, reps: 8, completed: false },
      ] },
    ],
  };

  assert.deepEqual(findWorkoutLogSets(log, exercise), [
    { weight: 0, reps: 12 },
    { weight: 24.5, reps: 6 },
  ]);
});

test("legacy history uses entered sets when checkmarks are missing and ignores skipped exercises", () => {
  const log: StoredWorkoutLog = {
    userId,
    date: new Date("2026-12-03"),
    exercises: [
      { exerciseId, isSkipped: true, sets: [{ weight: 60, reps: 8 }] },
      { name: "BENCH PRESS (BARBELL) ", sets: [
        { weight: "45", reps: "9" },
        { weight: "invalid", reps: 10 },
        { weight: 0, reps: 0 },
      ] },
    ],
  };

  assert.deepEqual(findWorkoutLogSets(log, exercise), [{ weight: 45, reps: 9 }]);
});

test("editing a past entry finds the stored ID or falls back to the exact exercise name", () => {
  assert.equal(findWorkoutLogExerciseIndex([
    { name: exercise.name },
    { exerciseId, name: "Old exercise name" },
  ], exercise), 1);
  assert.equal(findWorkoutLogExerciseIndex([
    { name: "Squat" },
    { name: " BENCH PRESS (BARBELL) " },
  ], exercise), 1);
});
