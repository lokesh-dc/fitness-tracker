import { MUSCLES, isMuscle, normalizeMuscle, type Muscle } from "@/lib/muscles";
import type { Equipment, Exercise, ExerciseDefinition } from "@/types/workout";

export const WORKOUT_SUGGESTION_MUSCLES = [...MUSCLES, "Cardio"] as const;
export type WorkoutSuggestionMuscle = Muscle | "Cardio";

export function isWorkoutSuggestionMuscle(value: string): value is WorkoutSuggestionMuscle {
	return value === "Cardio" || isMuscle(value);
}

export function exerciseNameKey(name: string) {
	return name.trim().toLowerCase();
}

export function findWorkoutExercise(
	catalog: readonly ExerciseDefinition[],
	name: string,
) {
	const key = exerciseNameKey(name);
	return catalog.find((exercise) => exerciseNameKey(exercise.name) === key);
}

export function workoutExerciseMuscle(exercise: ExerciseDefinition): string {
	const group = exercise.muscleGroup?.trim() || "Other";
	if (group.toLowerCase() === "back") {
		const name = exercise.name.toLowerCase();
		if (/back extension|hyperextension|reverse hyper/.test(name)) return "Lower Back";
		if (/\brow\b|rack pull/.test(name)) return "Upper Back";
		if (/shrug/.test(name)) return "Traps";
	}
	return normalizeMuscle(group) ?? group;
}

export function workoutExerciseMuscles(exercise: ExerciseDefinition): string[] {
	return [
		workoutExerciseMuscle(exercise),
		...(exercise.secondaryMuscles ?? []).map((muscle) => normalizeMuscle(muscle) ?? muscle),
	];
}

const EQUIPMENT_BY_NAME: [pattern: RegExp, type: Equipment, label: string][] = [
	[/\bsmith\b/i, "machines", "Smith machine"],
	[/\bdumbbells?\b|\bdb\b/i, "dumbbell", "Dumbbell"],
	[/\bbarbells?\b/i, "barbell", "Barbell"],
	[/\bez[ -]?bar\b/i, "barbell", "EZ bar"],
	[/\bcables?\b|\bpulleys?\b/i, "cables", "Cable"],
	[/\bkettlebells?\b|\bkb\b/i, "kettlebell", "Kettlebell"],
	[/\bbands?\b|\bbanded\b/i, "bands", "Resistance band"],
	[/\bmachines?\b/i, "machines", "Machine"],
	[/\bbody[ -]?weight\b|^(push[ -]?ups?|plank|side plank|dead bug|bird dog|air squat)$/i, "bodyweight", "Bodyweight"],
];

function equipmentLabel(name: string): string | undefined {
	return EQUIPMENT_BY_NAME.find(([pattern]) => pattern.test(name))?.[2];
}

export function workoutExerciseEquipment(name: string): Equipment[] {
	return EQUIPMENT_BY_NAME
		.filter(([pattern]) => pattern.test(name))
		.map(([, type]) => type);
}

export function workoutExerciseDetails(exercise: ExerciseDefinition): string {
	return [workoutExerciseMuscle(exercise), equipmentLabel(exercise.name)]
		.filter(Boolean)
		.join(" · ");
}

export function workoutMuscleFilters(catalog: readonly ExerciseDefinition[]) {
	const available = new Set(catalog.flatMap(workoutExerciseMuscles));
	return [
		...MUSCLES.filter((muscle) => available.delete(muscle)),
		...[...available].sort((a, b) => a.localeCompare(b)),
	];
}

export function searchWorkoutExercises(
	catalog: readonly ExerciseDefinition[],
	query: string,
	muscle: string,
) {
	const normalize = (value: string) => exerciseNameKey(value).replace(/[^a-z0-9]+/g, " ").trim();
	const search = normalize(query);
	const words = search.split(" ").filter(Boolean);

	return catalog
		.flatMap((exercise) => {
			const muscles = workoutExerciseMuscles(exercise);
			if (muscle && !muscles.includes(muscle)) return [];

			const names = [exercise.name, ...(exercise.aliases ?? [])].map(normalize);
			const searchText = [
				...names,
				...muscles.map(normalize),
				normalize(equipmentLabel(exercise.name) ?? ""),
			].join(" ");
			if (!words.every((word) => searchText.includes(word))) return [];

			const nameRank = !search ? 0 : names.includes(search) ? 3
				: names.some((name) => name.startsWith(search)) ? 2 : 1;
			return [{ exercise, rank: nameRank * 2 + Number(muscle === muscles[0]) }];
		})
		.sort((a, b) => b.rank - a.rank || a.exercise.name.localeCompare(b.exercise.name))
		.map(({ exercise }) => exercise);
}

export function getWorkoutExerciseAlternatives(
	exercise: Pick<Exercise, "name" | "alternatives">,
	workoutNames: readonly string[],
	catalog: readonly ExerciseDefinition[],
) {
	const definition = findWorkoutExercise(catalog, exercise.name);
	const excluded = new Set(workoutNames.map(exerciseNameKey));
	excluded.add(exerciseNameKey(exercise.name));

	const alternatives: ExerciseDefinition[] = [];
	for (const name of [...(exercise.alternatives ?? []), ...(definition?.alternatives ?? [])]) {
		const key = exerciseNameKey(name);
		if (excluded.has(key)) continue;
		const alternative = findWorkoutExercise(catalog, name);
		if (!alternative) continue;
		excluded.add(key);
		alternatives.push(alternative);
	}
	return alternatives;
}
