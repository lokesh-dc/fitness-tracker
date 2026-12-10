"use server";

import { getDb } from "@/lib/db-utils";
import { toUTCStartOfDay, toUTCDayString } from "@/lib/day-boundary";
import { bestEpleyFromSets, calculateEpley } from "@/lib/epley";
import { detectPlateau, type PlateauSession } from "@/lib/plateau";
import {
  findWorkoutLogSets,
  workoutExerciseLogFilter,
  WORKOUT_LOG_ORDER,
  type LoggedSet,
  type StoredWorkoutLog,
} from "@/lib/workout-log-sets";
import { ObjectId } from "mongodb";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

export type ExerciseHistorySession = {
  day: string;
  date: string;
  totalSets: number;
  topSetReps: number;
  topSetWeight: number;
  estimated1RM: number | null;
  sets: LoggedSet[];
};

export type ExerciseHistoryResult = {
  sessions: ExerciseHistorySession[];
  plateauDetected: boolean;
};

const historyDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export async function getExerciseHistory(
  exerciseName: string,
  options?: { exerciseId?: string; beforeDate?: string },
): Promise<ExerciseHistoryResult> {
  if (typeof exerciseName !== "string" || !exerciseName.trim()) {
    return { sessions: [], plateauDetected: false };
  }
  const exercise = { name: exerciseName, exerciseId: options?.exerciseId };
  const filter = workoutExerciseLogFilter([exercise]);
  if (!filter) return { sessions: [], plateauDetected: false };

  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId || !ObjectId.isValid(userId)) {
    return { sessions: [], plateauDetected: false };
  }

  const db = await getDb();
  const logs = db.collection<StoredWorkoutLog>("WorkoutLog")
    .find({
      ...filter,
      userId: new ObjectId(userId),
      ...(options?.beforeDate && { date: { $lt: toUTCStartOfDay(options.beforeDate) } }),
    })
    .project<StoredWorkoutLog>({ date: 1, exercises: 1 })
    .sort(WORKOUT_LOG_ORDER);

  const sessions: ExerciseHistorySession[] = [];
  const days = new Set<string>();
  const weightedSessions: PlateauSession[] = [];
  for await (const log of logs) {
    const day = toUTCDayString(log.date);
    if (days.has(day)) continue;
    const sets = findWorkoutLogSets(log, exercise);
    if (!sets) continue;

    const topSet = sets.reduce((best, set) =>
      set.weight > best.weight || (set.weight === best.weight && set.reps > best.reps) ? set : best);
    sessions.push({
      day,
      date: historyDate.format(log.date),
      totalSets: sets.length,
      topSetReps: topSet.reps,
      topSetWeight: topSet.weight,
      estimated1RM: calculateEpley(topSet.weight, topSet.reps),
      sets,
    });
    const best1RM = bestEpleyFromSets(sets);
    if (best1RM) {
      weightedSessions.push({ date: day, maxWeight: topSet.weight, estimated1RM: best1RM.estimated1RM });
    }
    days.add(day);
    if (sessions.length === 10) break;
  }

  return { sessions, plateauDetected: detectPlateau(weightedSessions) };
}
