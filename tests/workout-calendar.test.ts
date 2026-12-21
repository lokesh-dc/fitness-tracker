import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildWorkoutCalendar,
  leadingWorkoutMonthDays,
  shiftWorkoutMonth,
  workoutMonthDays,
  type CalendarTemplate,
} from "../src/lib/workout-calendar";

test("month navigation and Monday-first placement follow canonical day keys", () => {
  assert.equal(shiftWorkoutMonth("2027-01", -1), "2026-12");
  assert.equal(shiftWorkoutMonth("2026-12", 1), "2027-01");
  assert.equal(workoutMonthDays("2028-02").at(-1), "2028-02-29");
  assert.equal(leadingWorkoutMonthDays("2026-12"), 1);
  assert.equal(leadingWorkoutMonthDays("2026-11"), 6);
});

test("logs win over skips and only elapsed scheduled workouts are auto-skipped", () => {
  const { days } = buildWorkoutCalendar(
    "2026-12",
    "2026-12-10",
    [
      { date: new Date("2026-12-01"), exercises: [{ isSkipped: true }] },
      { date: new Date("2026-12-01"), exercises: [{ isDone: false, sets: [{ reps: 12, completed: true }] }] },
      { date: new Date("2026-12-04"), exercises: [{ sets: [{ reps: "8" }] }] },
      { date: "2026-12-05", exercises: [] },
      { date: "2026-12-06", exercises: [{ sets: [{ reps: 10, completed: false }] }] },
      { date: "2026-12-08", exercises: [{ isDone: false, sets: [{ reps: 10 }] }] },
      { date: "2026-12-10", exercises: [{ isSkipped: true }] },
    ],
    [{ id: "plan", startDate: "2026-12-01", numWeeks: 2 }],
    [
      { planId: "plan", dayOfWeek: 2, weekNumber: 1, exercises: [{}] },
      { planId: "plan", dayOfWeek: 4, weekNumber: 1, exercises: [{}] },
      { planId: "plan", dayOfWeek: 5, weekNumber: 1, exercises: [{}] },
    ],
    ["2026-12-09"],
  );

  assert.deepEqual(days, {
    "2026-12-01": "logged",
    "2026-12-03": "skipped",
    "2026-12-04": "logged",
    "2026-12-08": "skipped",
    "2026-12-09": "skipped",
    "2026-12-10": "skipped",
    "2026-12-11": "scheduled",
  });
});

test("specific-week rest days and replacement plans suppress previous schedules", () => {
  const templates: CalendarTemplate[] = [
    { planId: "older", dayOfWeek: 2, weekNumber: 1, exercises: [{}] },
    { planId: "older", dayOfWeek: 2, weekNumber: 2, exercises: [] },
    { planId: "newer", dayOfWeek: 6, weekNumber: 1, exercises: [{}] },
  ];
  const { days } = buildWorkoutCalendar(
    "2026-12",
    "2026-12-12",
    [],
    [
      { id: "older", startDate: "2026-12-01", numWeeks: 5 },
      { id: "newer", startDate: "2026-12-10", numWeeks: 1 },
    ],
    templates,
    [],
  );
  assert.deepEqual(days, {
    "2026-12-01": "skipped",
    "2026-12-12": "scheduled",
  });
});
