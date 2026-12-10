import { ObjectId, type Filter } from "mongodb";

export type ExerciseLogReference = { exerciseId?: string; name: string };
export type LoggedSet = { weight: number; reps: number };

type StoredExercise = {
  exerciseId?: ObjectId | string;
  name?: string;
  isSkipped?: boolean;
  sets?: Array<{
    weight?: number | string;
    reps?: number | string;
    completed?: boolean;
  } | null>;
};

export type StoredWorkoutLog = {
  userId: ObjectId;
  date: Date;
  createdAt?: Date;
  exercises?: StoredExercise[];
};

export const WORKOUT_LOG_ORDER = { date: -1, createdAt: -1, _id: -1 } as const;

export function findWorkoutLogExerciseIndex(
  entries: Pick<StoredExercise, "exerciseId" | "name">[],
  exercise: ExerciseLogReference,
): number {
  const id = exercise.exerciseId;
  const byId = id ? entries.findIndex((entry) => entry?.exerciseId?.toString() === id) : -1;
  if (byId !== -1) return byId;
  const name = exercise.name?.trim().toLowerCase();
  return name ? entries.findIndex((entry) => entry?.name?.trim().toLowerCase() === name) : -1;
}

export function workoutExerciseLogFilter(
  exercises: ExerciseLogReference[],
): Filter<StoredWorkoutLog> | null {
  const ids = [...new Set(exercises.map((exercise) => exercise.exerciseId).filter((id): id is string => Boolean(id)))]
    .flatMap((id) => ObjectId.isValid(id) ? [id, new ObjectId(id)] : [id]);
  const names = [...new Set(exercises.map((exercise) => exercise.name.trim()).filter(Boolean))]
    .map((name) => new RegExp(`^\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "i"));
  const matches: Filter<StoredExercise>[] = [];
  if (ids.length) matches.push({ exerciseId: { $in: ids } });
  if (names.length) matches.push({ name: { $in: names } });

  return matches.length ? {
    exercises: { $elemMatch: { $or: matches, isSkipped: { $ne: true }, "sets.0": { $exists: true } } },
  } : null;
}

export function findWorkoutLogSets(
  log: StoredWorkoutLog,
  exercise: ExerciseLogReference,
): LoggedSet[] | undefined {
  if (!Array.isArray(log.exercises)) return;
  const targetName = exercise.name.trim().toLowerCase();
  let nameMatch: LoggedSet[] | undefined;

  for (const entry of log.exercises) {
    if (!entry || entry.isSkipped || !Array.isArray(entry.sets)) continue;
    const matchesId = exercise.exerciseId && entry.exerciseId?.toString() === exercise.exerciseId;
    const matchesName = targetName && entry.name?.trim().toLowerCase() === targetName;
    if (!matchesId && !matchesName) continue;

    const validSets = entry.sets.flatMap((set) => {
      if (!set) return [];
      const weight = Number(set.weight ?? 0);
      const reps = Number(set.reps ?? 0);
      if (!Number.isFinite(weight) || !Number.isFinite(reps) || weight < 0 || reps < 0 || (!weight && !reps)) return [];
      return [{ weight, reps, completed: set.completed }];
    });
    const completedSets = validSets.filter((set) => set.completed === true);
    const sets = (completedSets.length ? completedSets : validSets).map(({ weight, reps }) => ({ weight, reps }));
    if (sets.length === 0) continue;
    if (matchesId) return sets;
    nameMatch ??= sets;
  }

  return nameMatch;
}
