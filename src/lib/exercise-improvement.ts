import type { ExerciseProgressDataPoint } from "@/types/workout";

export const EXERCISE_IMPROVEMENT_WINDOW_DAYS = 21;

export interface ExerciseProgressSession {
  date: Date;
  oneRM: number;
  maxWeight: number;
  totalSets: number;
}

export interface ExerciseProgressAgg {
  _id: string;
  muscleGroups: string[];
  sessions: ExerciseProgressSession[];
}

export interface ExerciseImprovement {
  exerciseName: string;
  muscleGroup: string;
  baselineOneRM: number;
  bestOneRM: number;
  deltaKg: number;
  deltaPercent: number;
  bestDate: string;
  sessionsInWindow: number;
  dataPoints: ExerciseProgressDataPoint[];
}

const roundWeight = (value: number) => Math.round(value * 10) / 10;

export function getExerciseProgressWindow(
  sessions: ExerciseProgressSession[],
  windowDays: number,
  now: Date,
) {
  const cutoff = new Date(now.getTime() - windowDays * 86_400_000);
  const data = sessions
    .map((session) => ({
      ...session,
      date: new Date(session.date),
      oneRM: roundWeight(session.oneRM),
      maxWeight: roundWeight(session.maxWeight),
    }))
    .filter((session) => session.date <= now)
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  return {
    data,
    prior: data.filter((session) => session.date < cutoff),
    recent: data.filter((session) => session.date >= cutoff),
  };
}

export function rankExerciseImprovements(
  exercises: ExerciseProgressAgg[],
  windowDays: number,
  now: Date,
): ExerciseImprovement[] {
  return exercises.flatMap(({ _id, muscleGroups, sessions }) => {
    const { prior, recent } = getExerciseProgressWindow(sessions, windowDays, now);
    if (recent.length === 0) return [];

    // If the exercise is new, its first session is a baseline.
    const baseline = prior.length > 0
      ? prior.reduce((best, session) => session.oneRM > best.oneRM ? session : best)
      : recent[0];
    const best = recent.reduce((best, session) => session.oneRM > best.oneRM ? session : best);
    if (baseline.oneRM <= 0 || best.oneRM <= baseline.oneRM) return [];

    const deltaKg = roundWeight(best.oneRM - baseline.oneRM);
    return [{
      exerciseName: _id,
      muscleGroup: muscleGroups[0] || "Other",
      baselineOneRM: baseline.oneRM,
      bestOneRM: best.oneRM,
      deltaKg,
      deltaPercent: (deltaKg / baseline.oneRM) * 100,
      bestDate: best.date.toISOString(),
      sessionsInWindow: recent.length,
      dataPoints: (prior.length > 0 ? [baseline, ...recent] : recent).map((session) => ({
        date: session.date.toISOString(),
        maxWeight: session.maxWeight,
        estimatedOneRM: session.oneRM,
        totalSets: session.totalSets,
      })),
    }];
  }).sort((a, b) => b.deltaPercent - a.deltaPercent || b.deltaKg - a.deltaKg || a.exerciseName.localeCompare(b.exerciseName));
}
