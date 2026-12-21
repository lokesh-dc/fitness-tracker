import { getExercises } from "@/app/actions/exercises";
import { suggestWorkoutExercises } from "@/lib/ai/workout-exercise-suggestions";
import { withAuth } from "@/lib/with-auth";
import { isWorkoutSuggestionMuscle, WORKOUT_SUGGESTION_MUSCLES } from "@/lib/workout-exercises";
import { EQUIPMENT_OPTIONS } from "@/types/workout";
import { NextResponse } from "next/server";

const equipmentOptions = new Set<string>(EQUIPMENT_OPTIONS.map(({ value }) => value));

export const POST = withAuth(async (request) => {
	const input = await request.json().catch(() => null);
	if (
		!Array.isArray(input?.workoutNames) ||
		input.workoutNames.length > 50 ||
		!input.workoutNames.every((name: unknown) => typeof name === "string" && name.length <= 200) ||
		(input.prompt !== undefined && (typeof input.prompt !== "string" || input.prompt.length > 240)) ||
		(input.muscles !== undefined && (!Array.isArray(input.muscles) ||
			input.muscles.length > WORKOUT_SUGGESTION_MUSCLES.length ||
			!input.muscles.every((muscle: unknown) => typeof muscle === "string" && isWorkoutSuggestionMuscle(muscle)))) ||
		(input.equipment !== undefined && (!Array.isArray(input.equipment) ||
			input.equipment.length > equipmentOptions.size ||
			!input.equipment.every((type: unknown) => typeof type === "string" && equipmentOptions.has(type))))
	) {
		return NextResponse.json({ error: "Invalid exercise suggestion request." }, { status: 400 });
	}

	try {
		const catalog = await getExercises();
		if (catalog.length === 0) {
			return NextResponse.json({ error: "The exercise library is unavailable. Try again shortly." }, { status: 503 });
		}
		const suggestions = await suggestWorkoutExercises(input, catalog, request.signal);
		return NextResponse.json({ suggestions });
	} catch (error) {
		if (!request.signal.aborted) console.error("Workout exercise suggestions failed:", error);
		return NextResponse.json(
			{ error: "AI suggestions are unavailable. You can still browse the library." },
			{ status: 503 },
		);
	}
});
