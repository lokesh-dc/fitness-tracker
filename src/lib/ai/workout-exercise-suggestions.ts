import { getGroqModel } from "@/lib/ai";
import {
	exerciseNameKey,
	workoutExerciseDetails,
	workoutExerciseEquipment,
	workoutExerciseMuscles,
	type WorkoutSuggestionMuscle,
} from "@/lib/workout-exercises";
import { EQUIPMENT_OPTIONS, type Equipment, type ExerciseDefinition } from "@/types/workout";

export interface WorkoutExerciseSuggestion {
	name: string;
	reason: string;
}

export interface WorkoutExerciseSuggestionInput {
	prompt?: string;
	muscles?: WorkoutSuggestionMuscle[];
	equipment?: Equipment[];
	workoutNames: string[];
}

export async function suggestWorkoutExercises(
	input: WorkoutExerciseSuggestionInput,
	catalog: readonly ExerciseDefinition[],
	signal: AbortSignal,
): Promise<WorkoutExerciseSuggestion[]> {
	const { prompt, muscles = [], equipment = [], workoutNames } = input;
	const targets = new Set<string>(muscles);
	const seen = new Set<string>();
	const candidates = catalog.filter((exercise) => {
		const key = exerciseNameKey(exercise.name);
		if (exercise.isCustom || seen.has(key)) return false;
		if (targets.size > 0 && !workoutExerciseMuscles(exercise).some((muscle) => targets.has(muscle))) return false;
		if (equipment.length > 0 && workoutExerciseEquipment(exercise.name).some((type) => !equipment.includes(type))) return false;
		seen.add(key);
		return true;
	});
	if (candidates.length === 0) return [];

	const apiKey = process.env.GROQ_API_KEY;
	const model = getGroqModel();
	if (!apiKey || apiKey === "your_groq_api_key_here" || !model) {
		throw new Error("Workout suggestion provider is not configured.");
	}

	const count = Math.min(8, Math.max(5, workoutNames.length));
	const equipmentLabels = EQUIPMENT_OPTIONS.filter(({ value }) => equipment.includes(value)).map(({ label }) => label);
	const lines = candidates.map((exercise, index) => [
		index + 1,
		exercise.name,
		workoutExerciseDetails(exercise),
		...workoutExerciseMuscles(exercise).slice(1),
	].join(" | "));

	const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
		method: "POST",
		signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
		headers: {
			"Content-Type": "application/json",
			Authorization: `Bearer ${apiKey}`,
		},
		body: JSON.stringify({
			model,
			temperature: 0.2,
			max_tokens: 1200,
			messages: [
				{
					role: "system",
					content: [
						"Select exercises from the numbered catalog for one workout. Cover the selected muscles, preferring movements that train them as primary muscles.",
						"Respect selected equipment limits and any exclusions in the athlete's note. If an exercise's equipment is unclear, only include it when you know it fits. Pick distinct movements.",
						"With no selected muscles or specific request, follow the current workout's focus, or choose a simple full-body session if it is empty.",
						"Return one line per selection as: catalog number | short reason. Describe how each move fits the request.",
						"Use catalog numbers only. Do not prescribe weights, sets, reps, or medical advice. Return NONE if no exercise fits.",
					].join(" "),
				},
				{
					role: "user",
					content: [
						`Pick up to ${count} exercises in workout order.`,
						`Current workout: ${JSON.stringify(workoutNames)}`,
						muscles.length ? `Target muscles: ${muscles.join(", ")}` : "",
						equipmentLabels.length ? `Available equipment only: ${equipmentLabels.join(", ")}` : "",
						prompt?.trim() ? `Athlete's note: ${JSON.stringify(prompt.trim())}` : "",
						"Catalog:",
						lines.join("\n"),
					].filter(Boolean).join("\n"),
				},
			],
		}),
	});

	if (!response.ok) throw new Error(`Workout suggestion provider returned ${response.status}.`);
	const data = await response.json();
	const content: unknown = data?.choices?.[0]?.message?.content;
	if (typeof content !== "string") throw new Error("Missing workout suggestions.");
	if (/^none[.!]?$/i.test(content.trim())) return [];

	const selections = new Map<number, WorkoutExerciseSuggestion>();
	for (const line of content.split("\n")) {
		const match = line.match(/^\s*(\d+)\s*\|\s*(.+)$/);
		if (!match) continue;
		const index = Number(match[1]) - 1;
		const exercise = candidates[index];
		if (!exercise || selections.has(index)) continue;
		selections.set(index, { name: exercise.name, reason: match[2].trim().slice(0, 160) });
		if (selections.size === count) break;
	}
	if (selections.size === 0) throw new Error("No valid workout suggestions in provider response.");
	return [...selections.values()];
}
