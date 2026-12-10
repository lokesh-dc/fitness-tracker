"use server";

import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db-utils";
import {
  WeightTrendData,
  SetLog,
  ExerciseTimelineEntry,
  MostImprovedExercise,
  WeeklyVolumeComparison,
  BodyWeightTrend,
  AllTimeStats,
  ThisMonthStats,
  AccountSummary,
  MuscleGroupPageData,
  MuscleGroupSummary,
  ExerciseProgressMap,
  ExerciseProgressDataPoint,
  WeeklyMuscleVolume,
  ExerciseDetailData,
  RepRangeDistribution,
  BestSession,
  MuscleGroupDetailPageData,
  NotImprovedExercise,
  MuscleRecovery,
} from "@/types/workout";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  toUTCStartOfDay,
  toUTCEndOfDay,
  toUTCDayString,
} from "@/lib/day-boundary";
import { MUSCLES, SECONDARY_WEIGHT } from "@/lib/muscles";
import { recoveryForMuscle } from "@/lib/recovery";
import {
  EXERCISE_IMPROVEMENT_WINDOW_DAYS,
  getExerciseProgressWindow,
  rankExerciseImprovements,
  type ExerciseProgressAgg,
} from "@/lib/exercise-improvement";

export async function getHighestWeightPR(exerciseName: string): Promise<{ weight: number; reps: number }> {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return { weight: 0, reps: 0 };
    const userId = new ObjectId((session.user as any).id);

    const db = await getDb();
    const record = await db.collection("ExerciseRecords").findOne({ userId, exerciseName });

    return {
      weight: record?.currentPR || 0,
      reps: record?.currentPRReps || 0
    };
  } catch (error) {
    console.error("Error fetching highest weight PR:", error);
    return { weight: 0, reps: 0 };
  }
}


export async function getHighestWeightPRsBulk(exerciseIds: string[], overrideUserId?: string): Promise<Record<string, { weight: number; reps: number }>> {
  try {
    let userIdStr = overrideUserId;
    if (!userIdStr) {
      const session = await getServerSession(authOptions);
      if (!session?.user) return {};
      userIdStr = (session.user as any).id;
    }
    const userId = new ObjectId(userIdStr);

    const db = await getDb();
    const records = await db.collection("ExerciseRecords")
      .find({ userId, exerciseId: { $in: exerciseIds } })
      .toArray();

    const prMap: Record<string, { weight: number; reps: number }> = {};
    records.forEach(doc => {
      prMap[doc.exerciseId] = {
        weight: doc.currentPR || 0,
        reps: doc.currentPRReps || 0
      };
    });

    return prMap;
  } catch (error) {
    console.error("Error fetching bulk PRs:", error);
    return {};
  }
}


export async function getRecentPRs(): Promise<{ name: string; weight: number; date: string; increment: number }[]> {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return [];
    const userId = new ObjectId((session.user as any).id);

    const db = await getDb();

    // A "recent PR" only counts when it actually beat a previous best —
    // first-time/swapped exercises bookmarked a baseline, not a PR.
    const records = await db.collection("ExerciseRecords")
      .find({ userId, currentPR: { $gt: 0 }, previousPR: { $gt: 0 } })
      .sort({ prDate: -1 })
      .limit(3)
      .toArray();

    return records.map(doc => ({
      name: doc.exerciseName,
      weight: doc.currentPR,
      date: doc.prDate instanceof Date ? doc.prDate.toISOString() : doc.prDate,
      increment: doc.previousPR > 0 ? Number((doc.currentPR - doc.previousPR).toFixed(2)) : 0
    }));
  } catch (error) {
    console.error("Error fetching recent PRs:", error);
    return [];
  }
}

export async function getExerciseHistory(exerciseName: string) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return null;
    const userId = new ObjectId((session.user as any).id);

    const db = await getDb();

    // Get the record for PR and history
    const record = await db.collection("ExerciseRecords").findOne({ userId, exerciseName });

    let suggestedSets = 3;
    let suggestedReps = 10;
    let lastWeight = 0;
    let pr = record?.currentPR || 0;

    if (record && record.history && record.history.length > 0) {
      // Get the latest history entry
      const latest = record.history[record.history.length - 1];
      suggestedSets = latest.totalSets || 3;
      suggestedReps = Math.round((latest.totalReps / latest.totalSets)) || 10;
      lastWeight = latest.maxWeight || 0;
    }

    return {
      pr,
      suggestedSets,
      suggestedReps,
      lastWeight
    };
  } catch (error) {
    console.error("Error fetching exercise history:", error);
    return null;
  }
}

export async function getBodyWeightTrend(): Promise<WeightTrendData[]> {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return [];
    const userId = new ObjectId((session.user as any).id);

    const db = await getDb();
    const logs = await db.collection("WorkoutLog").find({
      userId,
      bodyWeight: { $ne: null }
    })
      .sort({ date: 1 })
      .project({
        date: 1,
        bodyWeight: 1,
      })
      .toArray();

    const uniqueByDay = new Map<string, WeightTrendData>();

    logs.forEach((log) => {
      const dateStr = (log.date as Date).toISOString().split('T')[0];

      uniqueByDay.set(dateStr, {
        id: log._id.toString(),
        date: (log.date as Date).toISOString(),
        bodyWeight: log.bodyWeight as number,
      });
    });

    return Array.from(uniqueByDay.values());
  } catch (error) {
    console.error("Error fetching body weight trend:", error);
    return [];
  }
}

export async function getUserExercises(): Promise<string[]> {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return [];
    const userId = new ObjectId((session.user as any).id);

    const db = await getDb();
    // Query WorkoutLog for unique exercise names to ensure we see everything logged
    const names = await db.collection("WorkoutLog").distinct("exercises.name", { userId });
    return (names as string[]).filter(Boolean).sort();
  } catch (error) {
    console.error("Error fetching user exercises:", error);
    return [];
  }
}

export async function getExerciseProgress(exerciseName: string): Promise<{ date: string; weight: number }[]> {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return [];
    const userId = new ObjectId((session.user as any).id);

    const db = await getDb();

    // Query raw WorkoutLog instead of ExerciseRecords cache to avoid sync/duplicate issues
    const pipeline = [
      {
        $match: {
          userId,
          "exercises.name": exerciseName,
          "exercises.isSkipped": { $ne: true }
        }
      },
      { $unwind: "$exercises" },
      {
        $match: {
          "exercises.name": exerciseName,
          "exercises.isSkipped": { $ne: true }
        }
      },
      { $unwind: "$exercises.sets" },
      {
        $match: {
          "exercises.sets.weight": { $gt: 0 },
          $or: [
            { "exercises.sets.completed": true },
            { "exercises.sets.isDone": true },
            {
              $and: [
                { "exercises.sets.weight": { $gt: 0 } },
                { "exercises.sets.reps": { $gt: 0 } }
              ]
            }
          ]
        }
      },
      {
        $group: {
          _id: "$date",
          maxWeight: { $max: "$exercises.sets.weight" }
        }
      },
      { $sort: { "_id": 1 } }
    ];

    const results = await db.collection("WorkoutLog").aggregate(pipeline).toArray();

    return results.map((r: any) => ({
      date: r._id instanceof Date ? r._id.toISOString() : r._id,
      weight: r.maxWeight
    }));
  } catch (error) {
    console.error("Error fetching exercise progress:", error);
    return [];
  }
}

export async function getExerciseTimeline(
  exerciseName: string,
  from?: Date,
  to?: Date
): Promise<ExerciseTimelineEntry[]> {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return [];
    const userId = new ObjectId((session.user as any).id);

    const db = await getDb();

    const pipeline: any[] = [
      {
        $match: {
          userId,
          ...(from || to ? {
            date: {
              ...(from ? { $gte: from } : {}),
              ...(to ? { $lte: to } : {}),
            }
          } : {})
        }
      },
      { $unwind: '$exercises' },
      {
        $match: {
          'exercises.name': exerciseName,
          'exercises.isSkipped': { $ne: true }
        }
      },
      { $unwind: '$exercises.sets' },
      {
        $match: {
          'exercises.sets.weight': { $gt: 0 },
          // Count sets that are either completed OR have values (matching updateExerciseRecords logic)
          $or: [
            { 'exercises.sets.completed': true },
            { 'exercises.sets.isDone': true },
            {
              $and: [
                { 'exercises.sets.weight': { $gt: 0 } },
                { 'exercises.sets.reps': { $gt: 0 } }
              ]
            }
          ]
        }
      },
      {
        $group: {
          _id: '$date',
          maxWeight: { $max: '$exercises.sets.weight' },
          totalVolume: {
            $sum: {
              $multiply: ['$exercises.sets.weight', '$exercises.sets.reps']
            }
          },
          totalReps: { $sum: '$exercises.sets.reps' },
          totalSets: { $sum: 1 },
        }
      },
      { $sort: { _id: 1 } },
      { $limit: 200 }
    ];

    const results = await db.collection('WorkoutLog').aggregate(pipeline).toArray();

    // Fetch prDate from ExerciseRecords for PR marker
    const record = await db.collection('ExerciseRecords').findOne(
      { userId, exerciseName },
      { projection: { prDate: 1, history: 1 } }
    );

    // Only mark a PR when the current best actually beat a prior session —
    // a first-time/swapped entry is a baseline, not a milestone.
    const hadPriorSession = Array.isArray(record?.history)
      ? record!.history.length >= 2
      : false;

    // Normalize prDate for string comparison
    const prDateStr = record?.prDate && hadPriorSession
      ? new Date(record.prDate).toISOString().split('T')[0]
      : null;

    return results.map(r => {
      const avgRepsPerSet = r.totalSets > 0
        ? Math.round(r.totalReps / r.totalSets)
        : 1;

      // Use maxWeight and avgReps for the 1RM estimation as per plan
      const estimatedOneRM = calculateOneRM(r.maxWeight, avgRepsPerSet);

      const currentEntryDate = new Date(r._id);

      return {
        date: currentEntryDate.toISOString(),
        maxWeight: r.maxWeight,
        estimatedOneRM,
        totalVolume: r.totalVolume,
        totalSets: r.totalSets,
        totalReps: r.totalReps,
        avgRepsPerSet,
        isPR: currentEntryDate.toISOString().split('T')[0] === prDateStr,
      };
    });

  } catch (error) {
    console.error("Error fetching exercise timeline:", error);
    return [];
  }
}

function calculateOneRM(weight: number, reps: number): number {
  if (reps <= 1) return weight;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

async function getWeightedExerciseProgress(userId: ObjectId) {
  const db = await getDb();

  const pipeline = [
    { $match: { userId } },
    { $unwind: "$exercises" },
    { $match: { "exercises.isSkipped": { $ne: true }, "exercises.isDone": { $ne: false } } },
    {
      $lookup: {
        from: "Exercises",
        localField: "exercises.name",
        foreignField: "name",
        as: "exerciseDetails",
      },
    },
    { $unwind: { path: "$exerciseDetails", preserveNullAndEmptyArrays: true } },
    { $unwind: "$exercises.sets" },
    {
      $match: {
        "exercises.sets.weight": { $gt: 0 },
        "exercises.sets.reps": { $gt: 0 },
      },
    },
    {
      $addFields: {
        _setOneRM: {
          $add: [
            "$exercises.sets.weight",
            {
              $multiply: [
                "$exercises.sets.weight",
                { $divide: ["$exercises.sets.reps", 30] },
              ],
            },
          ],
        },
      },
    },
    {
      $group: {
        _id: { name: "$exercises.name", date: "$date" },
        muscleGroup: { $first: { $ifNull: ["$exerciseDetails.muscleGroup", "Other"] } },
        sessionBestOneRM: { $max: "$_setOneRM" },
        sessionMaxWeight: { $max: "$exercises.sets.weight" },
        totalSets: { $sum: 1 },
      },
    },
    { $sort: { "_id.date": 1 } },
    {
      $group: {
        _id: "$_id.name",
        muscleGroups: { $addToSet: "$muscleGroup" },
        sessions: {
          $push: {
            date: "$_id.date",
            oneRM: "$sessionBestOneRM",
            maxWeight: "$sessionMaxWeight",
            totalSets: "$totalSets",
          },
        },
      },
    },
    { $sort: { _id: 1 } },
  ];

  return db.collection("WorkoutLog").aggregate<ExerciseProgressAgg>(pipeline).toArray();
}

export async function getExercisesMostImproved() {
  const windowDays = EXERCISE_IMPROVEMENT_WINDOW_DAYS;
  const empty = { windowDays, exercises: [] };
  try {
    const session = await getServerSession(authOptions);
    const userId = (session?.user as { id?: string } | undefined)?.id;
    if (!userId) return empty;

    const now = new Date();
    const progress = await getWeightedExerciseProgress(new ObjectId(userId));
    return { windowDays, exercises: rankExerciseImprovements(progress, windowDays, now) };
  } catch (error) {
    console.error("Error in getExercisesMostImproved:", error);
    return empty;
  }
}

/**
 * EXERCISES NOT IMPROVED
 * Returns exercises that have NOT improved within the last `windowDays`.
 *  - "stalled": trained inside the window, but best est. 1RM did not beat the
 *    all-time best set before the window.
 *  - "unpracticed": not trained at all inside the window (no chance to improve).
 * Exercises that set a new all-time best inside the window are excluded.
 */
export async function getExercisesNotImproved(
  windowDays: number = EXERCISE_IMPROVEMENT_WINDOW_DAYS
): Promise<{
  windowDays: number;
  exercises: NotImprovedExercise[];
  improvedInWindow: number;
  mostStuck: NotImprovedExercise | null;
}> {
  const empty = {
    windowDays,
    exercises: [] as NotImprovedExercise[],
    improvedInWindow: 0,
    mostStuck: null as NotImprovedExercise | null,
  };

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return empty;
    const userId = new ObjectId((session.user as { id: string }).id);

    const now = new Date();

    const results = await getWeightedExerciseProgress(userId);

    // "Unpracticed" is scoped to exercises in the currently active planned
    // workout — otherwise the list would include every exercise ever logged
    // (i.e. simply "not in the plan anymore").
    const plannedNames = await getActivePlannedExerciseNames(userId);

    const exercises: NotImprovedExercise[] = [];
    let improvedInWindow = 0;
    let mostStuck: NotImprovedExercise | null = null;

    results.forEach((r: ExerciseProgressAgg) => {
      const name = r._id;
      const muscleGroup = r.muscleGroups?.[0] || "Other";
      const { data, prior, recent: window } = getExerciseProgressWindow(r.sessions, windowDays, now);
      if (data.length === 0) return;

      const bestPrior = prior.reduce((m, s) => Math.max(m, s.oneRM), 0);
      const bestWindow = window.reduce((m, s) => Math.max(m, s.oneRM), 0);
      const allBest = Math.max(bestPrior, bestWindow);

      const sessionsInWindow = window.length;
      const totalSessions = data.length;
      const isPlanned = plannedNames.has(name);

      // Only flag exercises that trained in the window but stayed flat,
      // or that are planned for the current program but weren't trained at all
      // during the window.
      let status: NotImprovedExercise["status"];
      if (sessionsInWindow === 0) {
        if (!isPlanned) return; // no longer part of the plan — skip
        status = "unpracticed";
      } else if (bestPrior > 0 && bestWindow <= bestPrior) {
        status = "stalled";
      } else {
        // New all-time best inside the window (or first ever session) — improved.
        improvedInWindow += 1;
        return;
      }

      const currentBestOneRM = bestWindow > 0 ? bestWindow : allBest;
      const currentMaxWeight =
        status === "stalled"
          ? window.reduce((m, s) => Math.max(m, s.maxWeight), 0)
          : Math.max(...data.map((s) => s.maxWeight), 0);
      // The first session that reached the all-time best is when the last
      // improvement happened — later sessions that merely tied it don't count.
      const lastImprovementSession = data.find((s) => s.oneRM >= allBest - 0.01) || null;

      const daysSinceLastImprovement = lastImprovementSession
        ? Math.floor((now.getTime() - lastImprovementSession.date.getTime()) / 86400000)
        : 0;

      const deltaPercent =
        status === "stalled" && bestPrior > 0
          ? Math.round(((bestWindow - bestPrior) / bestPrior) * 100)
          : 0;

      const exercise: NotImprovedExercise = {
        exerciseName: name,
        muscleGroup,
        status,
        isPlanned,
        bestOneRM: Math.round(allBest * 10) / 10,
        currentBestOneRM: Math.round(currentBestOneRM * 10) / 10,
        bestMaxWeight: Math.round(Math.max(...data.map((s) => s.maxWeight)) * 10) / 10,
        currentMaxWeight: Math.round(currentMaxWeight * 10) / 10,
        deltaPercent,
        totalSessions,
        sessionsInWindow,
        lastLoggedDate: data[data.length - 1].date.toISOString(),
        lastImprovementDate: lastImprovementSession
          ? lastImprovementSession.date.toISOString()
          : data[0].date.toISOString(),
        daysSinceLastImprovement,
        dataPoints: data.map((s) => ({
          date: s.date.toISOString(),
          maxWeight: s.maxWeight,
          estimatedOneRM: s.oneRM,
          totalSets: s.totalSets,
        })),
      };

      exercises.push(exercise);

      if (
        !mostStuck ||
        exercise.daysSinceLastImprovement > mostStuck.daysSinceLastImprovement
      ) {
        mostStuck = exercise;
      }
    });

    // Order: stalled ones (biggest regression / longest flat) first, then unpracticed.
    exercises.sort((a, b) => {
      if (a.status !== b.status) return a.status === "stalled" ? -1 : 1;
      if (a.status === "stalled") {
        return a.deltaPercent - b.deltaPercent || b.daysSinceLastImprovement - a.daysSinceLastImprovement;
      }
      return a.daysSinceLastImprovement - b.daysSinceLastImprovement;
    });

    return { windowDays, exercises, improvedInWindow, mostStuck };
  } catch (error) {
    console.error("Error in getExercisesNotImproved:", error);
    return empty;
  }
}

/**
 * Collects the exercise names scheduled in the user's most recent active plan
 * (status active, start date passed, not yet past its final week).
 */
async function getActivePlannedExerciseNames(userId: ObjectId): Promise<Set<string>> {
  try {
    const db = await getDb();
    const now = new Date();
    const todayStr = now.toISOString().split("T")[0];

    const activePlan = await db.collection("PlanDocument").findOne(
      {
        userId,
        startDate: { $lte: todayStr },
        status: { $nin: ["draft", "deleted"] },
      },
      { sort: { startDate: -1 } },
    );

    if (!activePlan) return new Set();

    const planStart = new Date(activePlan.startDate + "T00:00:00");
    const planEnd = new Date(planStart.getTime() + (activePlan.numWeeks * 7 - 1) * 86400000);
    if (now.getTime() > planEnd.getTime()) return new Set();

    const templates = (await db
      .collection("WorkoutTemplate")
      .find({
        planId: activePlan._id.toString(),
        userId,
        "exercises.0": { $exists: true },
      })
      .toArray()) as Array<{ exercises?: Array<{ name?: string }> }>;

    const names = new Set<string>();
    templates.forEach((t) => {
      (t.exercises || []).forEach((e) => {
        if (e.name) names.add(e.name);
      });
    });

    return names;
  } catch (error) {
    console.error("Error in getActivePlannedExerciseNames:", error);
    return new Set();
  }
}

/**
 * STREAK DATA
 */
export async function getStreakData(overrideUserId?: string): Promise<{
  currentStreak: number;
  longestStreak: number;
  lastWorkoutDate: string | null;
}> {
  try {
    let userId: ObjectId;
    if (overrideUserId) {
      userId = new ObjectId(overrideUserId);
    } else {
      const session = await getServerSession(authOptions);
      if (!session?.user) return { currentStreak: 0, longestStreak: 0, lastWorkoutDate: null };
      userId = new ObjectId((session.user as any).id);
    }

    const db = await getDb();

    // Helper to get local YYYY-MM-DD reliably
    const getLocalDayString = (d: Date) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };

    const parseLocalDayString = (dateStr: string) => {
      const [y, m, d] = dateStr.split('-').map(Number);
      return new Date(y, m - 1, d); // local midnight
    };

    const logs = await db.collection("WorkoutLog")
      .find({ userId })
      .sort({ date: -1 })
      .project({ date: 1, exercises: 1 })
      .toArray();

    // Only count logs that have at least one non-skipped exercise
    const validLogs = logs.filter(l => l.exercises && l.exercises.some((ex: any) => !ex.isSkipped));
    const uniqueDates = Array.from(new Set(
      validLogs.map(l => getLocalDayString(new Date(l.date)))
    ));
    const logSet = new Set(uniqueDates);

    const todayDate = new Date();
    todayDate.setHours(0, 0, 0, 0);

    let earliestDate = new Date(todayDate.getTime());
    if (uniqueDates.length > 0) {
      const oldestLog = parseLocalDayString(uniqueDates[uniqueDates.length - 1]);
      if (oldestLog < earliestDate) earliestDate = oldestLog;
    }

    const allPlans = await db.collection("PlanDocument").find({ userId, status: { $nin: ['draft', 'deleted'] } }).toArray();
    for (const plan of allPlans) {
      const [y, m, d] = plan.startDate.split('-').map(Number);
      const pStart = new Date(y, m - 1, d);
      if (pStart < earliestDate) earliestDate = pStart;
    }

    const planIds = allPlans.map(p => p._id.toString());
    const templates = await db.collection("WorkoutTemplate").find({
      planId: { $in: planIds },
      userId,
      "exercises.0": { $exists: true }
    }).toArray();

    const diffTime = todayDate.getTime() - earliestDate.getTime();
    const totalDays = Math.round(diffTime / 86400000) + 1;

    // Pre-calculate all planned dates + plan-covered dates for efficient lookup.
    // planCoveredSet = any day that falls inside an active plan's window —
    // these are the only days where a missed workout can be "rest" — while
    // plannedDatesSet = days that were actually scheduled as training days.
    const plannedDatesSet = new Set<string>();
    const planCoveredSet = new Set<string>();
    for (const plan of allPlans) {
      const [py, pm, pd] = plan.startDate.split('-').map(Number);
      const planStart = new Date(py, pm - 1, pd);
      const planEnd = new Date(planStart.getTime());
      planEnd.setDate(planEnd.getDate() + plan.numWeeks * 7 - 1);

      // Only iterate days where this plan is active
      const pStartCursor = new Date(Math.max(planStart.getTime(), earliestDate.getTime()));
      const pEndCursor = new Date(Math.min(planEnd.getTime(), todayDate.getTime()));

      const cursor = new Date(pStartCursor);
      while (cursor <= pEndCursor) {
        const dStr = getLocalDayString(cursor);
        planCoveredSet.add(dStr);
        const systemDay = cursor.getDay();
        const diffInDays = Math.round((cursor.getTime() - planStart.getTime()) / 86400000);
        const currentWeekIndex = Math.floor(diffInDays / 7) + 1;

        const hasSpecificWeekTemplates = templates.some(t => t.planId === plan._id.toString() && t.dayOfWeek === systemDay && t.weekNumber === currentWeekIndex);
        const hasWeek1Templates = templates.some(t => t.planId === plan._id.toString() && t.dayOfWeek === systemDay && t.weekNumber === 1);

        if (hasSpecificWeekTemplates || hasWeek1Templates) {
          plannedDatesSet.add(dStr);
        }
        cursor.setDate(cursor.getDate() + 1);
      }
    }

    let tempStreak = 0;
    let longestStreak = 0;

    for (let i = 0; i < totalDays; i++) {
      const dDate = new Date(earliestDate.getTime());
      dDate.setDate(dDate.getDate() + i);
      const dStr = getLocalDayString(dDate);

      const isLogged = logSet.has(dStr);
      const isToday = i === totalDays - 1;

      if (isLogged) {
        tempStreak++;
        longestStreak = Math.max(longestStreak, tempStreak);
      } else if (!isToday) {
        // A non-logged day breaks the streak when it was a scheduled training
        // day (missed workout) OR when it falls outside any active plan window
        // (took time off / no plan). The only tolerance is a rest day INSIDE
        // an active plan's window. Today never breaks the streak — you can
        // still log it.
        if (plannedDatesSet.has(dStr) || !planCoveredSet.has(dStr)) {
          tempStreak = 0;
        }
      }
    }

    return {
      currentStreak: tempStreak,
      longestStreak,
      lastWorkoutDate: uniqueDates[0] || null
    };
  } catch (error) {
    console.error("Error fetching streak data:", error);
    return { currentStreak: 0, longestStreak: 0, lastWorkoutDate: null };
  }
}

/**
 * MONTH WORKOUT DATES (FOR HEATMAP)
 */
export async function getMonthWorkoutDates(year: number, month: number, overrideUserId?: string): Promise<string[]> {
  try {
    let userId: ObjectId;
    if (overrideUserId) {
      userId = new ObjectId(overrideUserId);
    } else {
      const session = await getServerSession(authOptions);
      if (!session?.user) return [];
      userId = new ObjectId((session.user as any).id);
    }

    // UTC month bounds to match canonical UTC-midnight day-keys.
    const from = new Date(Date.UTC(year, month, 1));
    const to = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59));

    const db = await getDb();
    const logs = await db.collection("WorkoutLog").find({
      userId,
      date: { $gte: from, $lte: to }
    }).project({ date: 1 }).toArray();

    return Array.from(new Set(
      logs.map(l => new Date(l.date).toISOString().split('T')[0])
    ));
  } catch (error) {
    console.error("Error fetching month workout dates:", error);
    return [];
  }
}

/**
 * WEEK SNAPSHOT
 */
export async function getWeekSnapshot(overrideUserId?: string): Promise<{
  sessionsCompleted: number;
  sessionsPlanned: number;
  completedDays: number[];
  plannedDays: number[];
}> {
  try {
    let userId: ObjectId;
    if (overrideUserId) {
      userId = new ObjectId(overrideUserId);
    } else {
      const session = await getServerSession(authOptions);
      if (!session?.user) return { sessionsCompleted: 0, sessionsPlanned: 0, completedDays: [], plannedDays: [] };
      userId = new ObjectId((session.user as any).id);
    }

    const now = new Date();
    // Start of week (Monday); boundaries are UTC midnight so they line up
    // with the canonical UTC-midnight WorkoutLog day-keys.
    const startOfWeek = new Date(now);
    const day = startOfWeek.getDay();
    const diff = startOfWeek.getDate() - day + (day === 0 ? -6 : 1);
    startOfWeek.setDate(diff);
    const utcWeekStart = toUTCStartOfDay(startOfWeek);

    const endOfWeek = toUTCEndOfDay(
      new Date(utcWeekStart.getTime() + 6 * 86400000),
    );

    const db = await getDb();
    const logs = await db.collection("WorkoutLog").find({
      userId,
      date: { $gte: utcWeekStart, $lte: endOfWeek }
    }).project({ date: 1, exercises: 1 }).toArray();

    // Only count as completed if at least one exercise was not skipped
    const validLogs = logs.filter(l => l.exercises && l.exercises.some((ex: any) => !ex.isSkipped));

    const completedDays = Array.from(new Set(
      validLogs.map(l => {
        const d = new Date(l.date);
        return d.getDay() === 0 ? 6 : d.getDay() - 1; // 0=Mon, 6=Sun
      })
    ));

    // Get active plan from PlanDocument
    const activePlan = await db.collection("PlanDocument").findOne(
      { userId, startDate: { $lte: now.toISOString().split('T')[0] }, status: { $nin: ['draft', 'deleted'] } },
      { sort: { startDate: -1 } }
    );

    const plannedDays: number[] = [];
    if (activePlan) {
      const startDate = new Date(activePlan.startDate + "T00:00:00");
      const diffTime = Math.abs(now.getTime() - startDate.getTime());
      const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      const weekIndex = Math.floor(diffDays / 7) + 1;

      if (weekIndex <= activePlan.numWeeks) {
        const allTemplates = await db.collection("WorkoutTemplate").find({
          planId: activePlan._id.toString(),
          userId,
          "exercises.0": { $exists: true }
        }).toArray();

        for (let d = 0; d < 7; d++) {
          const hasSpecificWeek = allTemplates.some(t => t.dayOfWeek === d && t.weekNumber === weekIndex);
          const hasWeek1 = allTemplates.some(t => t.dayOfWeek === d && t.weekNumber === 1);

          if (hasSpecificWeek || hasWeek1) {
            const normalizedDay = d === 0 ? 6 : d - 1;
            plannedDays.push(normalizedDay);
          }
        }
      }
    }

    return {
      sessionsCompleted: completedDays.length,
      sessionsPlanned: plannedDays.length || 0,
      completedDays,
      plannedDays
    };
  } catch (error) {
    console.error("Error fetching week snapshot:", error);
    return { sessionsCompleted: 0, sessionsPlanned: 0, completedDays: [], plannedDays: [] };
  }
}

/**
 * NEXT PLANNED WORKOUT
 */
export async function getNextPlannedWorkout(overrideUserId?: string): Promise<{
  name: string;
  scheduledDay: string;
  exercises: string[];
  totalExercises: number;
  detail: Array<{ name: string; targetSets: number; targetReps: number; unit?: string }>;
} | null> {
  try {
    let userId: ObjectId;
    if (overrideUserId) {
      userId = new ObjectId(overrideUserId);
    } else {
      const session = await getServerSession(authOptions);
      if (!session?.user) return null;
      userId = new ObjectId((session.user as any).id);
    }

    const db = await getDb();
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    // Find active plan
    const activePlan = await db.collection("PlanDocument").findOne(
      { userId, startDate: { $lte: todayStr }, status: { $nin: ['draft', 'deleted'] } },
      { sort: { startDate: -1 } }
    );

    if (!activePlan) return null;

    const startDate = new Date(activePlan.startDate + "T00:00:00");
    const diffTime = Math.abs(now.getTime() - startDate.getTime());
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    const weekIndex = Math.floor(diffDays / 7) + 1;

    if (weekIndex > activePlan.numWeeks) return null;

    // Find templates for this plan
    const templates = await db.collection("WorkoutTemplate").find({
      planId: activePlan._id.toString(),
      userId,
      "exercises.0": { $exists: true }
    }).toArray();

    if (templates.length === 0) return null;

    const todayDay = now.getDay(); // 0=Sun, 1=Mon

    // Find next day with exercises from today forward (up to 7 days)
    let nextTemplate = null;
    let daysDiff = -1;

    for (let i = 0; i < 7; i++) {
      const checkDay = (todayDay + i) % 7;
      const t = templates.find(temp => temp.dayOfWeek === checkDay);

      if (t) {
        // If today, check if already logged (UTC day-key vs canonical storage).
        if (i === 0) {
          const startOfToday = toUTCStartOfDay(now);
          const todayLog = await db.collection("WorkoutLog").findOne({
            userId,
            date: { $gte: startOfToday }
          });
          if (todayLog && todayLog.exercises?.some((ex: any) => !ex.isSkipped)) continue;
        }
        nextTemplate = t;
        daysDiff = i;
        break;
      }
    }

    if (!nextTemplate) return null;

    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    let scheduledDay = dayNames[nextTemplate.dayOfWeek];
    if (daysDiff === 0) scheduledDay = "Today";
    if (daysDiff === 1) scheduledDay = "Tomorrow";

    return {
      name: nextTemplate.splitName || "Workout",
      scheduledDay,
      exercises: nextTemplate.exercises.slice(0, 3).map((e: any) => e.name),
      totalExercises: nextTemplate.exercises.length,
      detail: nextTemplate.exercises.map((e: any) => ({
        name: e.name,
        targetSets: e.targetSets,
        targetReps: e.targetReps,
        unit: e.unit,
      })),
    };
  } catch (error) {
    console.error("Error fetching next planned workout:", error);
    return null;
  }
}

export async function getTomorrowPlanDetail(): Promise<{
  planName: string;
  splitName: string;
  exercises: Array<{ name: string; targetSets: number; targetReps: number; unit?: string }>;
  totalExercises: number;
} | null> {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return null;
    const userId = new ObjectId((session.user as any).id);

    const db = await getDb();
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    const activePlan = await db.collection("PlanDocument").findOne(
      { userId, startDate: { $lte: todayStr }, status: { $nin: ['draft', 'deleted'] } },
      { sort: { startDate: -1 } }
    );
    if (!activePlan) return null;

    const startDate = new Date(activePlan.startDate + "T00:00:00");
    const diffTime = Math.abs(now.getTime() - startDate.getTime());
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    const weekIndex = Math.floor(diffDays / 7) + 1;

    if (weekIndex > activePlan.numWeeks) return null;

    const tomorrowDay = (new Date().getDay() + 1) % 7;

    const template = await db.collection("WorkoutTemplate").findOne({
      planId: activePlan._id.toString(),
      userId,
      dayOfWeek: tomorrowDay,
      $or: [{ weekNumber: weekIndex }, { weekNumber: 1 }]
    }, { sort: { weekNumber: -1 } });

    if (!template || !template.exercises || template.exercises.length === 0) return null;

    return {
      planName: activePlan.name || "Plan",
      splitName: template.splitName || "Workout",
      exercises: template.exercises.map((ex: any) => ({
        name: ex.name,
        targetSets: ex.targetSets,
        targetReps: ex.targetReps,
        unit: ex.unit,
      })),
      totalExercises: template.exercises.length,
    };
  } catch (error) {
    console.error("Error fetching tomorrow plan detail:", error);
    return null;
  }
}

export async function getMostTrainedMuscleGroups(userIdStr: string, limit: number = 5) {
  try {
    const db = await getDb();
    const userId = new ObjectId(userIdStr);

    const pipeline = [
      { $match: { userId } },
      { $unwind: '$exercises' },
      { $match: { 'exercises.isSkipped': { $ne: true } } },
      { $unwind: '$exercises.sets' },
      {
        $match: {
          'exercises.sets.weight': { $gt: 0 },
          'exercises.sets.reps': { $gt: 0 },
        }
      },
      {
        $lookup: {
          from: 'Exercises',
          localField: 'exercises.name',
          foreignField: 'name',
          as: 'exerciseDetails'
        }
      },
      {
        $unwind: {
          path: '$exerciseDetails',
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $group: {
          _id: '$exerciseDetails.muscleGroup',
          totalVolume: {
            $sum: {
              $multiply: [
                '$exercises.sets.weight',
                '$exercises.sets.reps'
              ]
            }
          }
        }
      },
      { $sort: { totalVolume: -1 } },
      { $limit: limit },
    ];

    const results = await db.collection('WorkoutLog').aggregate(pipeline).toArray();
    const grandTotal = results.reduce((acc, r) => acc + r.totalVolume, 0);

    return results.map(r => ({
      muscleGroup: r._id || 'Unknown',
      totalVolume: Math.round(r.totalVolume),
      percentageOfTotal: grandTotal > 0 ? Math.round((r.totalVolume / grandTotal) * 100) : 0,
    }));
  } catch (err) {
    console.error("Error in getMostTrainedMuscleGroups:", err);
    return [];
  }
}

export async function getMonthlyVolumeTrend(userIdStr: string, months: number = 6) {
  try {
    const db = await getDb();
    const userId = new ObjectId(userIdStr);

    const now = new Date();
    const startDate = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);

    const pipeline = [
      {
        $match: {
          userId,
          date: { $gte: startDate }
        }
      },
      { $unwind: '$exercises' },
      { $match: { 'exercises.isSkipped': { $ne: true } } },
      { $unwind: '$exercises.sets' },
      {
        $match: {
          'exercises.sets.weight': { $gt: 0 },
          'exercises.sets.reps': { $gt: 0 },
        }
      },
      {
        $group: {
          _id: {
            year: { $year: '$date' },
            month: { $month: '$date' },
          },
          totalVolume: {
            $sum: {
              $multiply: [
                '$exercises.sets.weight',
                '$exercises.sets.reps'
              ]
            }
          }
        }
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ];

    const results = await db.collection('WorkoutLog').aggregate(pipeline).toArray();

    const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    const volumeArray = Array.from({ length: months }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (months - 1) + i, 1);
      const year = d.getFullYear();
      const month = d.getMonth() + 1;

      const found = results.find(r => r._id.year === year && r._id.month === month);

      return {
        month: monthLabels[d.getMonth()],
        year,
        totalVolume: found ? Math.round(found.totalVolume) : 0,
      };
    });

    const current = volumeArray[volumeArray.length - 1].totalVolume;
    const previous = volumeArray[volumeArray.length - 2]?.totalVolume ?? 0;
    const trendPercent = previous > 0 ? Math.round(((current - previous) / previous) * 100) : null;

    return { months: volumeArray, trendPercent };
  } catch (err) {
    console.error("Error in getMonthlyVolumeTrend:", err);
    return { months: [], trendPercent: null };
  }
}

export async function getMissedWorkoutsThisMonth(userIdStr: string) {
  try {
    const db = await getDb();
    const userId = new ObjectId(userIdStr);

    const now = new Date();
    // UTC month bounds to match canonical UTC-midnight day-keys.
    const monthStart = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
    const monthEnd = new Date(
      Date.UTC(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999),
    );

    const loggedDocs = await db.collection('WorkoutLog').find({
      userId,
      date: { $gte: monthStart, $lte: monthEnd }
    }).project({ date: 1, exercises: 1 }).toArray();

    // Only count logs that have at least one non-skipped exercise
    const validLogs = loggedDocs.filter(l => l.exercises && l.exercises.some((ex: any) => !ex.isSkipped));
    const loggedDates = new Set(validLogs.map(l => toUTCDayString(l.date)));
    const sessionsLogged = loggedDates.size;

    // Find the most recent active plan
    const activePlan = await db.collection('PlanDocument').findOne({
      userId,
      startDate: { $lte: now.toISOString().split('T')[0] },
      status: { $nin: ['draft', 'deleted'] }
    }, { sort: { startDate: -1 } });

    if (!activePlan) {
      return {
        sessionsLogged,
        sessionsPlanned: 0,
        sessionsMissed: 0,
        completionPercent: 100,
        hasActivePlan: false,
      };
    }

    // Get templates for this plan that have exercises
    const templates = await db.collection('WorkoutTemplate').find({
      planId: activePlan._id.toString(),
      userId,
      'exercises.0': { $exists: true }
    }).toArray();

    if (!templates.length) {
      return {
        sessionsLogged,
        sessionsPlanned: 0,
        sessionsMissed: 0,
        completionPercent: 100,
        hasActivePlan: false,
      };
    }

    let sessionsPlanned = 0;
    // UTC "end of today" so the cursor below walks canonical UTC day-keys.
    const today = toUTCEndOfDay(new Date());

    const planStart = new Date(activePlan.startDate);

    // Iterate from month start to today or month end
    const cursor = new Date(monthStart);
    while (cursor <= today && cursor <= monthEnd) {
      // Check if plan was active on this day
      if (cursor >= planStart) {
        const dayOfWeek = cursor.getDay();

        // Calculate week index relative to plan start
        const diffInDays = Math.floor((cursor.getTime() - planStart.getTime()) / (1000 * 60 * 60 * 24));
        const weekIndex = Math.floor(diffInDays / 7) + 1;

        if (weekIndex <= activePlan.numWeeks) {
          const hasSession = templates.some(t =>
            t.dayOfWeek === dayOfWeek && (t.weekNumber === weekIndex || t.weekNumber === 1)
          );
          if (hasSession) sessionsPlanned++;
        }
      }
      cursor.setDate(cursor.getDate() + 1);
    }

    const sessionsMissed = Math.max(0, sessionsPlanned - sessionsLogged);
    const completionPercent = sessionsPlanned > 0
      ? Math.min(100, Math.round((sessionsLogged / sessionsPlanned) * 100))
      : 100;

    return {
      sessionsLogged,
      sessionsPlanned,
      sessionsMissed,
      completionPercent: sessionsPlanned > 0 ? Math.round((sessionsLogged / sessionsPlanned) * 100) : 100,
      hasActivePlan: true,
    };
  } catch (err) {
    console.error("Error in getMissedWorkoutsThisMonth:", err);
    return { sessionsLogged: 0, sessionsPlanned: 0, sessionsMissed: 0, completionPercent: 0, hasActivePlan: false };
  }
}

export async function getMostImprovedExercise(
  userId: string,
  days: number = 30
): Promise<MostImprovedExercise | null> {
  try {
    const db = await getDb();
    const since = new Date();
    since.setDate(since.getDate() - days);

    const pipeline = [
      // Step 1: Match logs in last 30 days
      {
        $match: {
          userId: new ObjectId(userId),
          date: { $gte: since }
        }
      },

      // Step 2: Unwind exercises
      { $unwind: '$exercises' },

      // Step 3: Only completed and NOT skipped exercises
      { $match: { 'exercises.isDone': true, 'exercises.isSkipped': { $ne: true } } },

      // Step 4: Unwind sets
      { $unwind: '$exercises.sets' },

      // Step 5: Filter zero-weight sets
      {
        $match: {
          'exercises.sets.weight': { $gt: 0 },
          'exercises.sets.reps': { $gt: 0 },
        }
      },

      // Step 6: Group by exercise name + date
      // Get max weight per session per exercise
      {
        $group: {
          _id: {
            exerciseName: '$exercises.name',
            date: { $dateToString: { format: "%Y-%m-%d", date: "$date" } }
          },
          maxWeight: { $max: '$exercises.sets.weight' }
        }
      },

      // Step 7: Sort by date ascending within each exercise
      { $sort: { '_id.date': 1 } },

      // Step 8: Group by exercise name — collect all session weights
      {
        $group: {
          _id: '$_id.exerciseName',
          weights: { $push: '$maxWeight' },
          sessionCount: { $sum: 1 }
        }
      },

      // Step 9: Only consider exercises logged at least twice
      { $match: { sessionCount: { $gte: 2 } } },

      // Step 10: Compute improvement
      {
        $addFields: {
          startWeight: { $arrayElemAt: ['$weights', 0] },
          endWeight: { $arrayElemAt: ['$weights', -1] },
        }
      },
      {
        $addFields: {
          improvementKg: { $subtract: ['$endWeight', '$startWeight'] },
          improvementPercent: {
            $multiply: [
              {
                $divide: [
                  { $subtract: ['$endWeight', '$startWeight'] },
                  { $arrayElemAt: ['$weights', 0] }
                ]
              },
              100
            ]
          }
        }
      },

      // Step 11: Only positive improvements
      { $match: { improvementKg: { $gt: 0 } } },

      // Step 12: Sort by improvement % descending, take top 1
      { $sort: { improvementPercent: -1 } },
      { $limit: 1 }
    ];

    const results = await db.collection('WorkoutLog').aggregate(pipeline).toArray();

    if (!results.length) return null;

    const r = results[0];
    return {
      exerciseName: r._id,
      startWeight: Math.round(r.startWeight * 10) / 10,
      endWeight: Math.round(r.endWeight * 10) / 10,
      improvementPercent: Math.round(r.improvementPercent),
      improvementKg: Math.round(r.improvementKg * 10) / 10,
      sessionCount: r.sessionCount,
    };
  } catch (error) {
    console.error("Error in getMostImprovedExercise:", error);
    return null;
  }
}

export async function getWeeklyVolumeComparison(
  userId: string
): Promise<WeeklyVolumeComparison> {
  try {
    const db = await getDb();

    // Get current week Mon 00:00 → Sun 23:59 (UTC day-keys).
    function getCurrentWeekRange(): { start: Date; end: Date } {
      const now = new Date();
      const dayOfWeek = now.getDay();
      const mondayLocal = new Date(now);
      mondayLocal.setDate(now.getDate() - ((dayOfWeek + 6) % 7));
      const monday = toUTCStartOfDay(mondayLocal);
      const sunday = toUTCEndOfDay(new Date(monday.getTime() + 6 * 86400000));
      return { start: monday, end: sunday };
    }

    const thisWeek = getCurrentWeekRange();
    const lastWeekStart = new Date(thisWeek.start);
    lastWeekStart.setDate(lastWeekStart.getDate() - 7);
    const lastWeekEnd = new Date(thisWeek.end);
    lastWeekEnd.setDate(lastWeekEnd.getDate() - 7);

    // Volume aggregation helper
    async function getVolumeForRange(
      uid: ObjectId,
      start: Date,
      end: Date
    ): Promise<number> {
      const pipeline = [
        { $match: { userId: uid, date: { $gte: start, $lte: end } } },
        { $unwind: '$exercises' },
        { $match: { 'exercises.isSkipped': { $ne: true } } },
        { $unwind: '$exercises.sets' },
        {
          $match: {
            'exercises.sets.weight': { $gt: 0 },
            'exercises.sets.reps': { $gt: 0 },
          }
        },
        {
          $group: {
            _id: null,
            totalVolume: {
              $sum: {
                $multiply: [
                  '$exercises.sets.weight',
                  '$exercises.sets.reps'
                ]
              }
            }
          }
        }
      ];

      const result = await db.collection('WorkoutLog').aggregate(pipeline).toArray();
      return result[0]?.totalVolume ?? 0;
    }

    const uid = new ObjectId(userId);
    // Run both in parallel
    const [thisWeekVolume, lastWeekVolume] = await Promise.all([
      getVolumeForRange(uid, thisWeek.start, thisWeek.end),
      getVolumeForRange(uid, lastWeekStart, lastWeekEnd),
    ]);

    const differenceKg = thisWeekVolume - lastWeekVolume;
    const differencePercent = lastWeekVolume > 0
      ? Math.round((differenceKg / lastWeekVolume) * 100)
      : 0;

    return {
      thisWeekVolume: Math.round(thisWeekVolume),
      lastWeekVolume: Math.round(lastWeekVolume),
      differenceKg: Math.round(differenceKg),
      differencePercent,
      trendDirection: differenceKg > 0
        ? 'up'
        : differenceKg < -2 ? 'down' : 'neutral',
    };
  } catch (error) {
    console.error("Error in getWeeklyVolumeComparison:", error);
    return {
      thisWeekVolume: 0,
      lastWeekVolume: 0,
      differenceKg: 0,
      differencePercent: 0,
      trendDirection: 'neutral',
    };
  }
}

export async function getProfileBodyWeightTrend(
  userId: string,
  limit: number = 8
): Promise<BodyWeightTrend> {
  try {
    const db = await getDb();

    // Fetch last N WorkoutLogs where bodyWeight exists and is > 0
    const logs = await db.collection('WorkoutLog')
      .find({
        userId: new ObjectId(userId),
        bodyWeight: { $exists: true, $gt: 0 }
      })
      .sort({ date: -1 })
      .limit(limit)
      .project({ date: 1, bodyWeight: 1 })
      .toArray();

    if (!logs.length) {
      return {
        entries: [],
        currentWeight: null,
        firstWeight: null,
        changeKg: null,
        changeDirection: null,
      };
    }

    // Reverse to get ascending order for chart
    const entries = logs
      .reverse()
      .map(l => ({
        date: l.date,
        weight: Math.round(l.bodyWeight * 10) / 10,
      }));

    const currentWeight = entries[entries.length - 1].weight;
    const firstWeight = entries[0].weight;
    const changeKg = Math.round((currentWeight - firstWeight) * 10) / 10;

    return {
      entries,
      currentWeight,
      firstWeight,
      changeKg,
      changeDirection: changeKg > 0.2
        ? 'up'
        : changeKg < -0.2 ? 'down' : 'neutral',
    };
  } catch (error) {
    console.error("Error in getBodyWeightTrend:", error);
    return {
      entries: [],
      currentWeight: null,
      firstWeight: null,
      changeKg: null,
      changeDirection: null,
    };
  }
}

export async function getAllTimeStats(userId: string): Promise<AllTimeStats> {
  try {
    const db = await getDb();

    const [workoutStats, prStats, streakDataResult] = await Promise.all([
      // Total workouts + total volume
      db.collection('WorkoutLog').aggregate([
        { $match: { userId: new ObjectId(userId) } },
        { $unwind: '$exercises' },
        { $match: { 'exercises.isSkipped': { $ne: true } } },
        { $unwind: '$exercises.sets' },
        {
          $match: {
            'exercises.sets.weight': { $gt: 0 },
            'exercises.sets.reps': { $gt: 0 },
          }
        },
        {
          $group: {
            _id: '$_id',   // group by workout first to count unique sessions
            sessionVolume: {
              $sum: {
                $multiply: [
                  '$exercises.sets.weight',
                  '$exercises.sets.reps'
                ]
              }
            }
          }
        },
        {
          $group: {
            _id: null,
            totalWorkouts: { $sum: 1 },
            totalVolumeKg: { $sum: '$sessionVolume' }
          }
        }
      ]).toArray(),

      // Total PRs broken — count exercises where history has
      // more than 1 entry (each new entry = a PR was broken)
      db.collection('ExerciseRecords').aggregate([
        { $match: { userId: new ObjectId(userId) } },
        {
          $project: {
            prCount: {
              $subtract: [{ $size: { $ifNull: ['$history', []] } }, 1]
            }
          }
        },
        {
          $group: {
            _id: null,
            totalPRsBroken: {
              $sum: {
                $max: ['$prCount', 0] // never negative
              }
            }
          }
        }
      ]).toArray(),

      // Reuse existing streak logic
      getStreakData(),
    ]);

    const stats = workoutStats[0];
    const prs = prStats[0];

    return {
      totalWorkouts: stats?.totalWorkouts ?? 0,
      totalVolumeKg: Math.round(stats?.totalVolumeKg ?? 0),
      totalPRsBroken: prs?.totalPRsBroken ?? 0,
      longestStreakDays: streakDataResult.longestStreak ?? 0,
    };
  } catch (error) {
    console.error("Error in getAllTimeStats:", error);
    return {
      totalWorkouts: 0,
      totalVolumeKg: 0,
      totalPRsBroken: 0,
      longestStreakDays: 0,
    };
  }
}

export async function getThisMonthStats(userId: string): Promise<ThisMonthStats> {
  try {
    const db = await getDb();
    const uid = new ObjectId(userId);

    const now = new Date();
    // UTC month bounds to match canonical UTC-midnight day-keys.
    const monthStart = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
    const monthEnd = new Date(
      Date.UTC(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999),
    );

    const [workoutStats, prsThisMonth] = await Promise.all([
      db.collection('WorkoutLog').aggregate([
        { $match: { userId: uid, date: { $gte: monthStart, $lte: monthEnd } } },
        { $unwind: '$exercises' },
        { $match: { 'exercises.isSkipped': { $ne: true } } },
        { $unwind: '$exercises.sets' },
        {
          $match: {
            'exercises.sets.weight': { $gt: 0 },
            'exercises.sets.reps': { $gt: 0 },
          }
        },
        {
          $group: {
            _id: '$_id',
            sessionVolume: {
              $sum: {
                $multiply: [
                  '$exercises.sets.weight',
                  '$exercises.sets.reps'
                ]
              }
            }
          }
        },
        {
          $group: {
            _id: null,
            workouts: { $sum: 1 },
            totalVolumeKg: { $sum: '$sessionVolume' }
          }
        }
      ]).toArray(),

      db.collection('ExerciseRecords').countDocuments({
        userId: uid,
        prDate: { $gte: monthStart, $lte: monthEnd },
      }),
    ]);

    const stats = workoutStats[0];

    return {
      workoutsThisMonth: stats?.workouts ?? 0,
      volumeThisMonth: Math.round(stats?.totalVolumeKg ?? 0),
      prsThisMonth: prsThisMonth ?? 0,
    };
  } catch (error) {
    console.error("Error in getThisMonthStats:", error);
    return {
      workoutsThisMonth: 0,
      volumeThisMonth: 0,
      prsThisMonth: 0,
    };
  }
}

export async function getAccountSummary(userId: string): Promise<AccountSummary> {
  try {
    const db = await getDb();
    const user = await db.collection('users').findOne(
      { _id: new ObjectId(userId) },
      { projection: { createdAt: 1 } }
    );

    if (!user) {
      throw new Error("User not found");
    }

    const memberSince = new Date(user.createdAt || user._id.getTimestamp());
    const now = new Date();

    const monthsTraining = Math.floor(
      (now.getFullYear() - memberSince.getFullYear()) * 12 +
      (now.getMonth() - memberSince.getMonth())
    );

    const memberSinceLabel = memberSince.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric'
    }); // e.g. "March 2025"

    return { memberSince, monthsTraining, memberSinceLabel };
  } catch (error) {
    console.error("Error in getAccountSummary:", error);
    const now = new Date();
    return {
      memberSince: now,
      monthsTraining: 0,
      memberSinceLabel: now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    };
  }
}

export async function getMuscleGroupPageData(): Promise<MuscleGroupPageData> {
  const emptyData: MuscleGroupPageData = {
    muscleGroups: [],
    exerciseProgress: {},
    trainingBalance: [],
    mostImproved: null,
    neglectedMuscles: []
  };

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return emptyData;
    const userId = new ObjectId((session.user as any).id);

    const [
      muscleGroups,
      exerciseProgress,
      sidebarData
    ] = await Promise.all([
      fetchMuscleGroupSummaries(userId),
      fetchExerciseProgressMap(userId),
      fetchSidebarAnalytics(userId)
    ]);

    return {
      muscleGroups,
      exerciseProgress,
      trainingBalance: sidebarData.trainingBalance,
      mostImproved: sidebarData.mostImproved,
      neglectedMuscles: sidebarData.neglectedMuscles
    };
  } catch (error) {
    console.error("Error in getMuscleGroupPageData:", error);
    return emptyData;
  }
}

async function fetchMuscleGroupSummaries(userId: ObjectId): Promise<MuscleGroupSummary[]> {
  try {
    const db = await getDb();

    const pipeline = [
      { $match: { userId } },
      { $unwind: "$exercises" },
      { $match: { "exercises.isSkipped": { $ne: true } } },
      {
        $lookup: {
          from: "Exercises",
          localField: "exercises.name",
          foreignField: "name",
          as: "exerciseDetails"
        }
      },
      { $unwind: { path: "$exerciseDetails", preserveNullAndEmptyArrays: true } },
      {
        $addFields: {
          muscleGroup: { $ifNull: ["$exerciseDetails.muscleGroup", "Other"] }
        }
      },
      { $unwind: "$exercises.sets" },
      {
        $match: {
          "exercises.sets.weight": { $gt: 0 },
          "exercises.sets.reps": { $gt: 0 }
        }
      },
      {
        $facet: {
          summaries: [
            {
              $group: {
                _id: "$muscleGroup",
                totalSets: { $sum: 1 },
                totalVolume: { $sum: { $multiply: ["$exercises.sets.weight", "$exercises.sets.reps"] } },
                sessionIds: { $addToSet: "$_id" },
                lastTrainedDate: { $max: "$date" },
                exerciseVolumes: {
                  $push: {
                    name: "$exercises.name",
                    volume: { $multiply: ["$exercises.sets.weight", "$exercises.sets.reps"] }
                  }
                }
              }
            }
          ],
          weeklySparklines: [
            {
              $addFields: {
                week: { $dateToString: { format: "%G-%V", date: "$date" } }
              }
            },
            {
              $group: {
                _id: { muscleGroup: "$muscleGroup", week: "$week" },
                totalSets: { $sum: 1 },
                totalVolume: { $sum: { $multiply: ["$exercises.sets.weight", "$exercises.sets.reps"] } },
                sessionIds: { $addToSet: "$_id" },
                exerciseVolumes: {
                  $push: {
                    name: "$exercises.name",
                    volume: { $multiply: ["$exercises.sets.weight", "$exercises.sets.reps"] }
                  }
                }
              }
            },
            { $sort: { "_id.week": 1 } }
          ]
        }
      }
    ];

    const [results] = await db.collection("WorkoutLog").aggregate(pipeline).toArray();

    if (!results) return [];

    const muscleGroups = results.summaries.map((s: any) => {
      // Find top exercise
      const exerciseVolumeMap: Record<string, number> = {};
      s.exerciseVolumes.forEach((ev: any) => {
        exerciseVolumeMap[ev.name] = (exerciseVolumeMap[ev.name] || 0) + ev.volume;
      });
      const topExercise = Object.entries(exerciseVolumeMap)
        .sort((a, b) => b[1] - a[1])[0]?.[0] || "Unknown";

      // Weekly data (all time for client filtering)
      const weeklyData = results.weeklySparklines
        .filter((ws: any) => ws._id.muscleGroup === s._id)
        .map((ws: any) => ({
          week: ws._id.week,
          totalSets: ws.totalSets,
          totalVolume: Math.round(ws.totalVolume),
          sessionCount: ws.sessionIds.length,
          exerciseVolumes: ws.exerciseVolumes
        }));

      return {
        muscleGroup: s._id,
        totalSets: s.totalSets,
        totalVolume: Math.round(s.totalVolume),
        sessionCount: s.sessionIds.length,
        lastTrainedDate: s.lastTrainedDate instanceof Date ? s.lastTrainedDate.toISOString() : s.lastTrainedDate,
        topExercise,
        weeklyData
      };
    });

    return muscleGroups;
  } catch (error) {
    console.error("Error in fetchMuscleGroupSummaries:", error);
    return [];
  }
}

async function fetchExerciseProgressMap(userId: ObjectId): Promise<ExerciseProgressMap> {
  try {
    const db = await getDb();

    // 1. Fetch WorkoutLog data
    const pipeline = [
      { $match: { userId } },
      { $unwind: "$exercises" },
      { $match: { "exercises.isSkipped": { $ne: true } } },
      {
        $lookup: {
          from: "Exercises",
          localField: "exercises.name",
          foreignField: "name",
          as: "exerciseDetails"
        }
      },
      { $unwind: { path: "$exerciseDetails", preserveNullAndEmptyArrays: true } },
      { $unwind: "$exercises.sets" },
      {
        $match: {
          "exercises.sets.weight": { $gt: 0 },
          "exercises.sets.reps": { $gt: 0 }
        }
      },
      {
        $group: {
          _id: { name: "$exercises.name", date: "$date" },
          muscleGroup: { $first: { $ifNull: ["$exerciseDetails.muscleGroup", "Other"] } },
          maxWeight: { $max: "$exercises.sets.weight" },
          // For estimated 1RM, we need the reps of the heaviest set
          sets: { $push: { weight: "$exercises.sets.weight", reps: "$exercises.sets.reps" } },
          totalSets: { $sum: 1 }
        }
      },
      { $sort: { "_id.date": 1 } }
    ];

    const results = await db.collection("WorkoutLog").aggregate(pipeline).toArray();

    // 2. Fetch ExerciseRecords for PR markers
    const records = await db.collection("ExerciseRecords").find({ userId }).toArray();
    const recordsMap: Record<string, { prDate?: string; currentPR?: number }> = {};
    records.forEach(r => {
      const hadPriorSession = Array.isArray(r.history)
        ? r.history.length >= 2
        : false;
      recordsMap[r.exerciseName] = {
        prDate: r.prDate && hadPriorSession
          ? (r.prDate instanceof Date ? r.prDate.toISOString() : r.prDate)
          : undefined,
        currentPR: r.currentPR
      };
    });

    // 3. Assemble map
    const progressMap: ExerciseProgressMap = {};

    results.forEach((r: any) => {
      const name = r._id.name;
      if (!progressMap[name]) {
        progressMap[name] = {
          muscleGroup: r.muscleGroup,
          prDate: recordsMap[name]?.prDate,
          currentPR: recordsMap[name]?.currentPR,
          dataPoints: []
        };
      }

      // Find the heaviest set to calculate 1RM
      const heaviestSet = r.sets.sort((a: any, b: any) => b.weight - a.weight)[0];
      const estimatedOneRM = calculateOneRM(heaviestSet.weight, heaviestSet.reps);

      progressMap[name].dataPoints.push({
        date: r._id.date instanceof Date ? r._id.date.toISOString() : r._id.date,
        maxWeight: r.maxWeight,
        estimatedOneRM,
        totalSets: r.totalSets
      });
    });

    return progressMap;
  } catch (error) {
    console.error("Error in fetchExerciseProgressMap:", error);
    return {};
  }
}

async function fetchSidebarAnalytics(userId: ObjectId): Promise<{
  trainingBalance: { muscleGroup: string; volumePercent: number }[];
  mostImproved: { muscleGroup: string; percentChange: number; topExercise: string } | null;
  neglectedMuscles: { muscleGroup: string; daysSinceLastTrained: number }[];
}> {
  try {
    const db = await getDb();
    const now = new Date();
    const fourWeeksAgo = new Date(now);
    fourWeeksAgo.setDate(fourWeeksAgo.getDate() - 28);
    const eightWeeksAgo = new Date(now);
    eightWeeksAgo.setDate(eightWeeksAgo.getDate() - 56);

    // 1. Training Balance (Last 4 weeks)
    const balancePipeline = [
      { $match: { userId, date: { $gte: fourWeeksAgo } } },
      { $unwind: "$exercises" },
      { $match: { "exercises.isSkipped": { $ne: true } } },
      {
        $lookup: {
          from: "Exercises",
          localField: "exercises.name",
          foreignField: "name",
          as: "exerciseDetails"
        }
      },
      { $unwind: { path: "$exerciseDetails", preserveNullAndEmptyArrays: true } },
      { $unwind: "$exercises.sets" },
      { $match: { "exercises.sets.weight": { $gt: 0 }, "exercises.sets.reps": { $gt: 0 } } },
      {
        $group: {
          _id: { $ifNull: ["$exerciseDetails.muscleGroup", "Other"] },
          volume: { $sum: { $multiply: ["$exercises.sets.weight", "$exercises.sets.reps"] } }
        }
      }
    ];

    const balanceResults = await db.collection("WorkoutLog").aggregate(balancePipeline).toArray();
    const totalVol = balanceResults.reduce((acc, r) => acc + r.volume, 0);
    const trainingBalance = balanceResults.map(r => ({
      muscleGroup: r._id,
      volumePercent: totalVol > 0 ? Math.round((r.volume / totalVol) * 100) : 0
    })).sort((a, b) => b.volumePercent - a.volumePercent);

    // 2. Most Improved (Last 4 weeks vs 4 weeks before)
    const improvementPipeline = [
      { $match: { userId, date: { $gte: eightWeeksAgo } } },
      { $unwind: "$exercises" },
      { $match: { "exercises.isSkipped": { $ne: true } } },
      {
        $lookup: {
          from: "Exercises",
          localField: "exercises.name",
          foreignField: "name",
          as: "exerciseDetails"
        }
      },
      { $unwind: { path: "$exerciseDetails", preserveNullAndEmptyArrays: true } },
      { $unwind: "$exercises.sets" },
      { $match: { "exercises.sets.weight": { $gt: 0 }, "exercises.sets.reps": { $gt: 0 } } },
      {
        $group: {
          _id: {
            muscleGroup: { $ifNull: ["$exerciseDetails.muscleGroup", "Other"] },
            period: { $cond: [{ $gte: ["$date", fourWeeksAgo] }, "current", "previous"] }
          },
          avgMaxWeight: { $avg: "$exercises.sets.weight" },
          exerciseVolumes: {
            $push: {
              name: "$exercises.name",
              volume: { $multiply: ["$exercises.sets.weight", "$exercises.sets.reps"] }
            }
          }
        }
      }
    ];

    const improvementResults = await db.collection("WorkoutLog").aggregate(improvementPipeline).toArray();

    // Group by muscle group
    const muscleGroupStats: Record<string, { current?: number; previous?: number; exercises: Record<string, number> }> = {};
    improvementResults.forEach(r => {
      const mg = r._id.muscleGroup;
      if (!muscleGroupStats[mg]) muscleGroupStats[mg] = { exercises: {} };
      if (r._id.period === "current") {
        muscleGroupStats[mg].current = r.avgMaxWeight;
        r.exerciseVolumes.forEach((ev: any) => {
          muscleGroupStats[mg].exercises[ev.name] = (muscleGroupStats[mg].exercises[ev.name] || 0) + ev.volume;
        });
      } else {
        muscleGroupStats[mg].previous = r.avgMaxWeight;
      }
    });

    let mostImproved = null;
    let maxImprovement = -Infinity;

    Object.entries(muscleGroupStats).forEach(([mg, stats]) => {
      if (stats.current !== undefined && stats.previous !== undefined && stats.previous > 0) {
        const diff = ((stats.current - stats.previous) / stats.previous) * 100;
        if (diff > maxImprovement) {
          maxImprovement = diff;
          const topEx = Object.entries(stats.exercises).sort((a, b) => b[1] - a[1])[0]?.[0] || "Unknown";
          mostImproved = {
            muscleGroup: mg,
            percentChange: Math.round(diff),
            topExercise: topEx
          };
        }
      }
    });

    // 3. Neglected Muscles
    const lastTrainedPipeline = [
      { $match: { userId } },
      { $unwind: "$exercises" },
      { $match: { "exercises.isSkipped": { $ne: true } } },
      {
        $lookup: {
          from: "Exercises",
          localField: "exercises.name",
          foreignField: "name",
          as: "exerciseDetails"
        }
      },
      { $unwind: { path: "$exerciseDetails", preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: { $ifNull: ["$exerciseDetails.muscleGroup", "Other"] },
          lastTrained: { $max: "$date" }
        }
      }
    ];

    const lastTrainedResults = await db.collection("WorkoutLog").aggregate(lastTrainedPipeline).toArray();
    const neglectedMuscles = lastTrainedResults
      .map(r => {
        const lastTrained = new Date(r.lastTrained);
        const diffDays = Math.floor((now.getTime() - lastTrained.getTime()) / (1000 * 60 * 60 * 24));
        return {
          muscleGroup: r._id,
          daysSinceLastTrained: diffDays
        };
      })
      .filter(m => m.daysSinceLastTrained > 14)
      .sort((a, b) => b.daysSinceLastTrained - a.daysSinceLastTrained);

    return {
      trainingBalance,
      mostImproved,
      neglectedMuscles
    };
  } catch (error) {
    console.error("Error in fetchSidebarAnalytics:", error);
    return { trainingBalance: [], mostImproved: null, neglectedMuscles: [] };
  }
}

/**
 * MUSCLE GROUP DETAIL
 */

export async function getMuscleGroupDetail(muscleGroupSlug: string): Promise<MuscleGroupDetailPageData | null> {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return null;
    const userId = new ObjectId((session.user as any).id);
    const db = await getDb();

    // Convert slug (e.g. "full-body") to search term or use regex
    // We'll use case-insensitive regex for the muscle group name
    const mgSearch = muscleGroupSlug.replace(/-/g, " ");

    const [
      volumeHistory,
      exerciseDetails,
      heatmapData,
      repDistribution,
      bestSessionResult
    ] = await Promise.all([
      fetchVolumeHistory(userId, mgSearch),
      fetchExerciseDetails(userId, mgSearch),
      fetchHeatmapData(userId, mgSearch),
      fetchRepDistribution(userId, mgSearch),
      fetchBestSession(userId, mgSearch)
    ]);

    // Calculate rolling average volume (4-week) server-side
    const weeklyVolume = volumeHistory.map((week, idx, arr) => {
      const last4Weeks = arr.slice(Math.max(0, idx - 3), idx + 1);
      const avg = last4Weeks.reduce((acc, w) => acc + w.totalVolume, 0) / last4Weeks.length;
      return { ...week, rollingAvgVolume: Math.round(avg) };
    });

    const mgName = mgSearch.split(' ').map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(' ');

    return {
      muscleGroup: mgName,
      totalExercises: exerciseDetails.length,
      totalSessions: exerciseDetails.reduce((acc, ex) => acc + ex.totalSessions, 0), // This is an approx, we could get distinct dates
      weeklyVolume,
      exercises: exerciseDetails,
      heatmapDates: heatmapData,
      repRangeDistribution: {
        ...repDistribution,
        interpretation: getRepRangeInterpretation(repDistribution, mgName)
      },
      bestSession: bestSessionResult
    };
  } catch (error) {
    console.error("Error in getMuscleGroupDetail:", error);
    return null;
  }
}

async function fetchVolumeHistory(userId: ObjectId, mgName: string): Promise<WeeklyMuscleVolume[]> {
  try {
    const db = await getDb();
    const pipeline = [
      { $match: { userId } },
      { $unwind: "$exercises" },
      { $match: { "exercises.isSkipped": { $ne: true } } },
      {
        $lookup: {
          from: "Exercises",
          localField: "exercises.name",
          foreignField: "name",
          as: "exerciseDetails"
        }
      },
      { $unwind: "$exerciseDetails" },
      { $match: { "exerciseDetails.muscleGroup": { $regex: new RegExp(`^${mgName}$`, "i") } } },
      { $unwind: "$exercises.sets" },
      { $match: { "exercises.sets.weight": { $gt: 0 }, "exercises.sets.reps": { $gt: 0 } } },
      {
        $group: {
          _id: {
            year: { $isoWeekYear: "$date" },
            week: { $isoWeek: "$date" }
          },
          weekStart: { $min: "$date" },
          totalVolume: { $sum: { $multiply: ["$exercises.sets.weight", "$exercises.sets.reps"] } },
          totalSets: { $sum: 1 },
          sessionIds: { $addToSet: "$_id" }
        }
      },
      { $sort: { "_id.year": 1, "_id.week": 1 } }
    ];

    const results = await db.collection("WorkoutLog").aggregate(pipeline).toArray();
    if (results.length === 0) return [];

    // Fill missing weeks
    const filledWeeks: WeeklyMuscleVolume[] = [];
    const firstWeek = results[0];
    const lastWeek = results[results.length - 1];

    let current = new Date(firstWeek.weekStart);
    current.setDate(current.getDate() - (current.getDay() === 0 ? 6 : current.getDay() - 1)); // Back to Monday
    const end = new Date();

    const resultsMap = new Map(results.map(r => [`${r._id.year}-W${r._id.week}`, r]));

    while (current <= end) {
      const year = current.getFullYear();
      // Simple week calculation for filling, but we should match $isoWeek
      // We'll use a helper to get ISO week string
      const isoWeekStr = getISOWeekString(current);
      const data = resultsMap.get(isoWeekStr);

      filledWeeks.push({
        week: isoWeekStr,
        weekStart: current.toISOString(),
        totalVolume: data ? Math.round(data.totalVolume) : 0,
        totalSets: data ? data.totalSets : 0,
        sessionCount: data ? data.sessionIds.length : 0
      });

      current.setDate(current.getDate() + 7);
    }

    return filledWeeks;
  } catch (error) {
    console.error("Error in fetchVolumeHistory:", error);
    return [];
  }
}

function getISOWeekString(date: Date): string {
  // UTC getters: inputs are canonical UTC-midnight day-keys, so local getters
  // would misattribute them near midnight in offset timezones.
  const tempDate = new Date(date.getTime());
  tempDate.setUTCHours(0, 0, 0, 0);
  tempDate.setUTCDate(tempDate.getUTCDate() + 3 - ((tempDate.getUTCDay() + 6) % 7));
  const week1 = new Date(Date.UTC(tempDate.getUTCFullYear(), 0, 4));
  const weekNum = 1 + Math.round(((tempDate.getTime() - week1.getTime()) / 86400000 - 3 + ((week1.getUTCDay() + 6) % 7)) / 7);
  return `${tempDate.getUTCFullYear()}-W${weekNum}`;
}

async function fetchExerciseDetails(userId: ObjectId, mgName: string): Promise<ExerciseDetailData[]> {
  try {
    const db = await getDb();

    // 1. Fetch WorkoutLog data for progress
    const pipeline = [
      { $match: { userId } },
      { $unwind: "$exercises" },
      { $match: { "exercises.isSkipped": { $ne: true } } },
      {
        $lookup: {
          from: "Exercises",
          localField: "exercises.name",
          foreignField: "name",
          as: "exerciseDetails"
        }
      },
      { $unwind: "$exerciseDetails" },
      { $match: { "exerciseDetails.muscleGroup": { $regex: new RegExp(`^${mgName}$`, "i") } } },
      { $unwind: "$exercises.sets" },
      { $match: { "exercises.sets.weight": { $gt: 0 }, "exercises.sets.reps": { $gt: 0 } } },
      {
        $group: {
          _id: { name: "$exercises.name", date: "$date" },
          maxWeight: { $max: "$exercises.sets.weight" },
          sets: { $push: { weight: "$exercises.sets.weight", reps: "$exercises.sets.reps" } },
          totalSets: { $sum: 1 },
          totalVolume: { $sum: { $multiply: ["$exercises.sets.weight", "$exercises.sets.reps"] } }
        }
      },
      { $sort: { "_id.date": 1 } }
    ];

    const logResults = await db.collection("WorkoutLog").aggregate(pipeline).toArray();

    // 2. Fetch PR records
    const prRecords = await db.collection("ExerciseRecords").find({ userId }).toArray();
    const prMap = new Map(prRecords.map(r => [r.exerciseName, r]));

    // 3. Group by exercise
    const exerciseGroups = new Map<string, ExerciseDetailData>();

    logResults.forEach(r => {
      const name = r._id.name;
      if (!exerciseGroups.has(name)) {
        const pr = prMap.get(name);
        exerciseGroups.set(name, {
          exerciseName: name,
          currentPR: pr?.currentPR || 0,
          currentPRReps: pr?.currentPRReps || 0,
          prDate: pr?.prDate instanceof Date ? pr.prDate.toISOString() : pr?.prDate,
          currentEstimatedOneRM: 0,
          totalSets: 0,
          totalSessions: 0,
          firstLoggedDate: r._id.date instanceof Date ? r._id.date.toISOString() : r._id.date,
          lastLoggedDate: r._id.date instanceof Date ? r._id.date.toISOString() : r._id.date,
          dataPoints: []
        });
      }

      const ex = exerciseGroups.get(name)!;
      const heaviestSet = r.sets.sort((a: any, b: any) => b.weight - a.weight)[0];
      const est1RM = calculateOneRM(heaviestSet.weight, heaviestSet.reps);

      ex.dataPoints.push({
        date: r._id.date instanceof Date ? r._id.date.toISOString() : r._id.date,
        maxWeight: r.maxWeight,
        estimatedOneRM: est1RM,
        totalSets: r.totalSets,
        maxWeightReps: heaviestSet.reps,
        totalVolume: Math.round(r.totalVolume)
      } as any);

      ex.totalSets += r.totalSets;
      ex.totalSessions += 1;
      ex.lastLoggedDate = r._id.date instanceof Date ? r._id.date.toISOString() : r._id.date;
      ex.currentEstimatedOneRM = est1RM; // Last one will be the current one due to sort
    });

    return Array.from(exerciseGroups.values());
  } catch (error) {
    console.error("Error in fetchExerciseDetails:", error);
    return [];
  }
}

async function fetchHeatmapData(userId: ObjectId, mgName: string): Promise<string[]> {
  try {
    const db = await getDb();
    const pipeline = [
      { $match: { userId } },
      { $unwind: "$exercises" },
      { $match: { "exercises.isSkipped": { $ne: true } } },
      {
        $lookup: {
          from: "Exercises",
          localField: "exercises.name",
          foreignField: "name",
          as: "exerciseDetails"
        }
      },
      { $unwind: "$exerciseDetails" },
      { $match: { "exerciseDetails.muscleGroup": { $regex: new RegExp(`^${mgName}$`, "i") } } },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$date" } }
        }
      },
      { $sort: { "_id": 1 } }
    ];

    const results = await db.collection("WorkoutLog").aggregate(pipeline).toArray();
    return results.map(r => r._id);
  } catch (error) {
    console.error("Error in fetchHeatmapData:", error);
    return [];
  }
}

async function fetchRepDistribution(userId: ObjectId, mgName: string): Promise<RepRangeDistribution> {
  const emptyDist = { strength: 0, strengthHyper: 0, hypertrophy: 0, endurance: 0, total: 0 };
  try {
    const db = await getDb();
    const pipeline = [
      { $match: { userId } },
      { $unwind: "$exercises" },
      { $match: { "exercises.isSkipped": { $ne: true } } },
      {
        $lookup: {
          from: "Exercises",
          localField: "exercises.name",
          foreignField: "name",
          as: "exerciseDetails"
        }
      },
      { $unwind: "$exerciseDetails" },
      { $match: { "exerciseDetails.muscleGroup": { $regex: new RegExp(`^${mgName}$`, "i") } } },
      { $unwind: "$exercises.sets" },
      { $match: { "exercises.sets.weight": { $gt: 0 }, "exercises.sets.reps": { $gt: 0 } } },
      {
        $group: {
          _id: null,
          strength: { $sum: { $cond: [{ $lte: ["$exercises.sets.reps", 5] }, 1, 0] } },
          strengthHyper: { $sum: { $cond: [{ $and: [{ $gt: ["$exercises.sets.reps", 5] }, { $lte: ["$exercises.sets.reps", 10] }] }, 1, 0] } },
          hypertrophy: { $sum: { $cond: [{ $and: [{ $gt: ["$exercises.sets.reps", 10] }, { $lte: ["$exercises.sets.reps", 15] }] }, 1, 0] } },
          endurance: { $sum: { $cond: [{ $gt: ["$exercises.sets.reps", 15] }, 1, 0] } },
          total: { $sum: 1 }
        }
      }
    ];

    const [result] = await db.collection("WorkoutLog").aggregate(pipeline).toArray();
    return (result as unknown as RepRangeDistribution) || emptyDist;
  } catch (error) {
    console.error("Error in fetchRepDistribution:", error);
    return emptyDist;
  }
}

async function fetchBestSession(userId: ObjectId, mgName: string): Promise<BestSession | null> {
  try {
    const db = await getDb();
    const pipeline = [
      { $match: { userId } },
      { $unwind: "$exercises" },
      { $match: { "exercises.isSkipped": { $ne: true } } },
      {
        $lookup: {
          from: "Exercises",
          localField: "exercises.name",
          foreignField: "name",
          as: "exerciseDetails"
        }
      },
      { $unwind: "$exerciseDetails" },
      { $match: { "exerciseDetails.muscleGroup": { $regex: new RegExp(`^${mgName}$`, "i") } } },
      { $unwind: "$exercises.sets" },
      { $match: { "exercises.sets.weight": { $gt: 0 }, "exercises.sets.reps": { $gt: 0 } } },
      {
        $group: {
          _id: "$_id",
          date: { $first: "$date" },
          name: { $first: "$name" },
          volume: { $sum: { $multiply: ["$exercises.sets.weight", "$exercises.sets.reps"] } },
          sets: { $sum: 1 },
          exercises: { $addToSet: "$exercises.name" }
        }
      },
      { $sort: { volume: -1 } },
      { $limit: 1 }
    ];

    const [result] = await db.collection("WorkoutLog").aggregate(pipeline).toArray();
    if (!result) return null;

    return {
      date: result.date instanceof Date ? result.date.toISOString() : result.date,
      workoutName: result.name || "Untitled Session",
      totalVolume: Math.round(result.volume),
      totalSets: result.sets,
      exerciseCount: result.exercises.length
    };
  } catch (error) {
    console.error("Error in fetchBestSession:", error);
    return null;
  }
}

function getRepRangeInterpretation(dist: RepRangeDistribution, muscleGroup: string): string {
  if (dist.total === 0) return "No training data available for rep range analysis.";

  const maxVal = Math.max(dist.strength, dist.strengthHyper, dist.hypertrophy, dist.endurance);

  if (dist.strength === maxVal && dist.strength / dist.total > 0.5) {
    return `You primarily train ${muscleGroup} for strength, spending most of your sets in the 1–5 rep range. This builds maximum force output but less muscle volume. Consider adding some higher-rep work for hypertrophy.`;
  }
  if (dist.hypertrophy === maxVal && dist.hypertrophy / dist.total > 0.5) {
    return `Your ${muscleGroup} training is optimized for muscle growth, with most sets in the 11–15 rep range. This is an effective range for hypertrophy. Make sure you're also including heavier work to build your strength base.`;
  }

  const isBalanced = [dist.strength, dist.strengthHyper, dist.hypertrophy, dist.endurance].every(v => v / dist.total <= 0.5);
  if (isBalanced) {
    return `Your ${muscleGroup} training is well-balanced across rep ranges, developing both strength and hypertrophy. This is a solid approach for overall development.`;
  }

  if (dist.strength === maxVal) return `You lean towards strength training for ${muscleGroup}.`;
  if (dist.strengthHyper === maxVal) return `You spend most of your time in the strength-hypertrophy crossover range (6-10 reps) for ${muscleGroup}. This is great for both power and size.`;
  if (dist.hypertrophy === maxVal) return `You focus on the traditional hypertrophy range for ${muscleGroup}.`;
  return `You focus on high-rep endurance training for ${muscleGroup}.`;
}

/* -------------------------------------------------------------------------- */
/* Muscle recovery                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Returns estimated recovery data for every canonical muscle based on
 * WorkoutLog entries in the last 7 days.
 *
 * Rules:
 *  - Primary sets contribute weight 1; secondary sets contribute SECONDARY_WEIGHT (0.5).
 *  - Zero-weight or zero-rep sets are filtered out.
 *  - exerciseId is stored as a string in WorkoutLog, so we match by name
 *    (the reliable path for 99%+ of logs).
 *  - Always returns all 16 muscles; untrained ones have state='untrained'.
 *  - Read-only. No DB writes.
 */
export async function getMuscleRecovery(): Promise<MuscleRecovery[]> {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      // Return all muscles as untrained for unauthenticated calls
      return MUSCLES.map((m) => ({
        muscle: m,
        state: "untrained",
        pct: 0,
        hoursLeft: 0,
        lastTrainedAt: null,
        lastSessionSets: 0,
        totalSets7d: 0,
        totalVolume7d: 0,
      }));
    }

    const userId = new ObjectId((session.user as { id: string }).id);
    const db = await getDb();
    const logs = db.collection("WorkoutLog");

    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const rows = await logs
      .aggregate([
        // Step 1: logs in the last 7 days for this user
        { $match: { userId, date: { $gte: since } } },
        { $unwind: "$exercises" },
        { $unwind: "$exercises.sets" },
        // Step 2: filter ghost / warmup sets (warm-ups never appear in logs per spec)
        {
          $match: {
            "exercises.sets.weight": { $gt: 0 },
            "exercises.sets.reps": { $gt: 0 },
          },
        },
        // Step 3: look up exercise by name (99%+ resolve; by-ID is unreliable because
        // WorkoutLog stores a custom string exerciseId, not the Exercises _id)
        {
          $lookup: {
            from: "Exercises",
            localField: "exercises.name",
            foreignField: "name",
            as: "ex",
          },
        },
        {
          $unwind: {
            path: "$ex",
            preserveNullAndEmptyArrays: true,
          },
        },
        // Step 4: build contrib list — primary muscle at weight 1, secondaries at SECONDARY_WEIGHT
        {
          $addFields: {
            contrib: {
              $concatArrays: [
                // Primary: use resolved muscleGroup, fall back to exercises.name for unresolved
                [
                  {
                    m: {
                      $ifNull: ["$ex.muscleGroup", null],
                    },
                    w: 1,
                  },
                ],
                // Secondaries
                {
                  $map: {
                    input: { $ifNull: ["$ex.secondaryMuscles", []] },
                    as: "s",
                    in: { m: "$$s", w: SECONDARY_WEIGHT },
                  },
                },
              ],
            },
            setVolume: {
              $multiply: ["$exercises.sets.weight", "$exercises.sets.reps"],
            },
          },
        },
        // Step 5: flatten contributions, drop entries where muscle is null / Cardio / Other
        { $unwind: "$contrib" },
        {
          $match: {
            "contrib.m": {
              $in: MUSCLES as unknown as string[],
            },
          },
        },
        // Step 6: group by (muscle, log) to get per-session effective sets
        {
          $group: {
            _id: { muscle: "$contrib.m", logId: "$_id" },
            effSets: { $sum: "$contrib.w" },
            // Volume is weighted by contribution weight
            volume: {
              $sum: { $multiply: ["$setVolume", "$contrib.w"] },
            },
            // Use completedAt if available, else date
            trainedAt: {
              $max: { $ifNull: ["$completedAt", "$date"] },
            },
          },
        },
        // Step 7: sort sessions most-recent first so $first in next group = last session
        { $sort: { trainedAt: -1 } },
        // Step 8: collapse sessions into one row per muscle
        {
          $group: {
            _id: "$_id.muscle",
            lastTrainedAt: { $first: "$trainedAt" },
            lastSessionSets: { $first: "$effSets" },
            totalSets7d: { $sum: "$effSets" },
            totalVolume7d: { $sum: "$volume" },
          },
        },
      ])
      .toArray();

    // Build a map for O(1) lookup
    const map = new Map(
      rows.map((r) => [
        r._id as string,
        {
          lastTrainedAt: r.lastTrainedAt as Date | null,
          lastSessionSets: r.lastSessionSets as number,
          totalSets7d: r.totalSets7d as number,
          totalVolume7d: r.totalVolume7d as number,
        },
      ]),
    );

    const now = Date.now();

    // Always return all 16 muscles
    return MUSCLES.map((muscle) => {
      const row = map.get(muscle);

      if (!row || !row.lastTrainedAt || row.lastSessionSets <= 0) {
        return {
          muscle,
          state: "untrained" as const,
          pct: 0,
          hoursLeft: 0,
          lastTrainedAt: null,
          lastSessionSets: 0,
          totalSets7d: 0,
          totalVolume7d: 0,
        };
      }

      const { state, pct, hoursLeft } = recoveryForMuscle(
        muscle,
        row.lastTrainedAt,
        row.lastSessionSets,
        now,
      );

      return {
        muscle,
        state,
        pct,
        hoursLeft,
        lastTrainedAt: row.lastTrainedAt.toISOString(),
        lastSessionSets: Math.round(row.lastSessionSets * 10) / 10,
        totalSets7d: Math.round(row.totalSets7d * 10) / 10,
        totalVolume7d: Math.round(row.totalVolume7d),
      };
    });
  } catch (error) {
    console.error("getMuscleRecovery error:", error);
    // Return all muscles as untrained on error so the page still renders
    return MUSCLES.map((m) => ({
      muscle: m,
      state: "untrained" as const,
      pct: 0,
      hoursLeft: 0,
      lastTrainedAt: null,
      lastSessionSets: 0,
      totalSets7d: 0,
      totalVolume7d: 0,
    }));
  }
}
