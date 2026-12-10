import assert from "node:assert/strict";
import { test } from "node:test";
import { MuscleType } from "react-body-highlighter";
import {
	mapCategoryToPolygons,
	mapPolygonToCategory,
} from "../src/components/ui/VisualMuscleSelector";
import { suggestWorkoutExercises } from "../src/lib/ai/workout-exercise-suggestions";
import {
	getWorkoutExerciseAlternatives,
	searchWorkoutExercises,
	workoutExerciseDetails,
	workoutMuscleFilters,
} from "../src/lib/workout-exercises";
import type { Exercise, ExerciseDefinition } from "../src/types/workout";

const catalog: ExerciseDefinition[] = [
	{ name: "Lat Pulldown (Cable)", muscleGroup: "Lats", unit: "reps" },
	{ name: "Chest-Supported Dumbbell Row", muscleGroup: "Upper Back", unit: "reps" },
	{ name: "Back Extension", muscleGroup: "Back" as ExerciseDefinition["muscleGroup"], unit: "reps" },
	{ name: "Romanian Deadlift (Barbell)", muscleGroup: "Hamstrings", secondaryMuscles: ["Lower Back"], unit: "reps", aliases: ["RDL"] },
	{ name: "My Custom Row", muscleGroup: "Upper Back", unit: "reps", isCustom: true },
];

test("the back anatomy selects each catalog region independently", () => {
	const groups = ["Back", "Lats", "Upper Back", "Lower Back", "Traps"];
	assert.equal(mapPolygonToCategory(MuscleType.UPPER_BACK, groups), "Upper Back");
	assert.equal(mapPolygonToCategory(MuscleType.LOWER_BACK, groups), "Lower Back");
	assert.equal(mapPolygonToCategory(MuscleType.TRAPEZIUS, groups), "Traps");
	assert.deepEqual(mapCategoryToPolygons("Lats"), [MuscleType.UPPER_BACK]);
	assert.equal(mapPolygonToCategory(MuscleType.LOWER_BACK, ["Back"]), "Back");
});

test("the visual picker keeps obliques and adductors distinct from neighboring targets", () => {
	const groups = ["Abs", "Obliques", "Quads", "Adductors"];
	assert.equal(mapPolygonToCategory(MuscleType.OBLIQUES, groups), "Obliques");
	assert.equal(mapPolygonToCategory(MuscleType.ABDUCTOR, groups), "Adductors");
	assert.deepEqual(mapCategoryToPolygons("Quads"), [MuscleType.QUADRICEPS]);
});

test("workout search handles aliases, equipment and primary or secondary back muscles", () => {
	assert.deepEqual(workoutMuscleFilters(catalog), ["Lats", "Upper Back", "Lower Back", "Hamstrings"]);
	assert.deepEqual(searchWorkoutExercises(catalog, "", "Lower Back"), [catalog[2], catalog[3]]);
	assert.deepEqual(searchWorkoutExercises(catalog, "dumbbell supported", "Upper Back"), [catalog[1]]);
	assert.deepEqual(searchWorkoutExercises(catalog, "rdl", "Lower Back"), [catalog[3]]);
	assert.equal(workoutExerciseDetails(catalog[1]), "Upper Back · Dumbbell");
});

test("quick swaps list saved plan and library alternatives that are available for this workout", () => {
	const exercise: Exercise = {
		exerciseId: "pulldown",
		name: catalog[0].name,
		targetSets: 3,
		targetReps: 10,
		sets: [],
		alternatives: [catalog[1].name.toUpperCase(), catalog[3].name, "Unknown exercise"],
	};
	const exerciseCatalog = [
		{ ...catalog[0], alternatives: [catalog[1].name, catalog[2].name, catalog[0].name] },
		...catalog.slice(1),
	];
	assert.deepEqual(
		getWorkoutExerciseAlternatives(exercise, [exercise.name, catalog[3].name.toLowerCase()], exerciseCatalog),
		[catalog[1], catalog[2]],
	);
});

test("structured muscle and equipment choices narrow the catalog without a note", async (t) => {
	const key = process.env.GROQ_API_KEY;
	process.env.GROQ_API_KEY = "test-key";
	t.after(() => {
		if (key === undefined) delete process.env.GROQ_API_KEY;
		else process.env.GROQ_API_KEY = key;
	});
	const provider = t.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
		const prompt = JSON.parse(String(options.body)).messages[1].content;
		const [choices, candidates] = prompt.split("Catalog:\n");
		assert.match(choices, /Target muscles: Upper Back, Lower Back/);
		assert.match(choices, /Available equipment only: Dumbbell/);
		assert.doesNotMatch(choices, /Athlete's note/);
		assert.match(candidates, /1 \| Chest-Supported Dumbbell Row/);
		assert.match(candidates, /2 \| Dumbbell Back Extension/);
		assert.doesNotMatch(candidates, /Cable|Barbell|Dumbbell Curl/);
		return Response.json({ choices: [{ message: { content: "1 | Upper back work.\n1 | Duplicate\n99 | Unknown exercise\n2 | Lower back work." } }] });
	});
	const result = await suggestWorkoutExercises(
		{ muscles: ["Upper Back", "Lower Back"], equipment: ["dumbbell"], workoutNames: [] },
		[
			catalog[1],
			{ name: "Cable Row", muscleGroup: "Upper Back", unit: "reps" },
			{ name: "Dumbbell Curl", muscleGroup: "Biceps", unit: "reps" },
			catalog[3],
			{ name: "Dumbbell Back Extension", muscleGroup: "Lower Back", unit: "reps" },
		],
		new AbortController().signal,
	);
	assert.equal(provider.mock.callCount(), 1);
	assert.deepEqual(result.map(({ name }) => name), ["Chest-Supported Dumbbell Row", "Dumbbell Back Extension"]);
});
