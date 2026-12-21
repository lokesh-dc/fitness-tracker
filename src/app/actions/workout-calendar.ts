"use server";

import { ObjectId } from "mongodb";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getDb } from "@/lib/db-utils";
import { toUTCStartOfDay } from "@/lib/day-boundary";
import { getUserToday } from "@/lib/user-day";
import {
  buildWorkoutCalendar,
  shiftWorkoutMonth,
  type CalendarPlan,
  type CalendarTemplate,
  type CalendarWorkoutLog,
  type WorkoutCalendarMonth,
} from "@/lib/workout-calendar";

export async function getWorkoutCalendar(month?: string): Promise<WorkoutCalendarMonth> {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId || !ObjectId.isValid(userId)) throw new Error("Unauthorized");

  const today = await getUserToday();
  const selectedMonth = month ?? today.slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(selectedMonth)) throw new Error("Invalid calendar month");

  const start = `${selectedMonth}-01`;
  const end = `${shiftWorkoutMonth(selectedMonth, 1)}-01`;
  const db = await getDb();
  const objectUserId = new ObjectId(userId);

  const planFilter = { userId: objectUserId, status: { $nin: ["draft", "deleted"] } };
  const planFields = { startDate: 1, numWeeks: 1 };
  const [logs, monthPlans, previousPlan, customWorkouts] = await Promise.all([
    db.collection("WorkoutLog")
      .find({ userId: objectUserId, date: { $gte: toUTCStartOfDay(start), $lt: toUTCStartOfDay(end) } })
      .project<CalendarWorkoutLog>({ date: 1, "exercises.isSkipped": 1, "exercises.isDone": 1, "exercises.sets.reps": 1, "exercises.sets.completed": 1 })
      .toArray(),
    db.collection("PlanDocument")
      .find({ ...planFilter, startDate: { $gte: start, $lt: end } })
      .sort({ startDate: -1, _id: -1 })
      .project<Omit<CalendarPlan, "id"> & { _id: ObjectId }>(planFields)
      .toArray(),
    db.collection("PlanDocument").findOne<Omit<CalendarPlan, "id"> & { _id: ObjectId }>(
      { ...planFilter, startDate: { $lt: start } },
      { projection: planFields, sort: { startDate: -1, _id: -1 } },
    ),
    db.collection("CustomWorkoutPlans")
      .find({ userId, date: { $gte: start, $lt: end }, "exerciseNames.0": { $exists: true } })
      .project<{ date: string }>({ date: 1 })
      .toArray(),
  ]);

  const plans = (previousPlan ? [...monthPlans, previousPlan] : monthPlans)
    .map(({ _id, ...plan }) => ({ ...plan, id: _id.toString() }));
  const templates = plans.length > 0
    ? await db.collection("WorkoutTemplate")
      .find({ userId: objectUserId, planId: { $in: plans.map((plan) => plan.id) } })
      .project<CalendarTemplate>({ planId: 1, dayOfWeek: 1, weekNumber: 1, exercises: { $slice: 1 } })
      .toArray()
    : [];

  return buildWorkoutCalendar(selectedMonth, today, logs, plans, templates, customWorkouts.map(({ date }) => date));
}
