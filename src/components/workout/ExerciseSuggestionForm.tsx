"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Check, Loader2, Sparkles } from "lucide-react";
import { VisualMuscleSelector } from "@/components/ui/VisualMuscleSelector";
import { pickerPrimaryButton } from "@/components/workout/WorkoutExercisePicker";
import type { WorkoutExerciseSuggestion, WorkoutExerciseSuggestionInput } from "@/lib/ai/workout-exercise-suggestions";
import { cn } from "@/lib/utils";
import {
	findWorkoutExercise,
	isWorkoutSuggestionMuscle,
	WORKOUT_SUGGESTION_MUSCLES,
	workoutExerciseMuscle,
	type WorkoutSuggestionMuscle,
} from "@/lib/workout-exercises";
import { EQUIPMENT_OPTIONS, type Equipment, type ExerciseDefinition } from "@/types/workout";

function toggleChoice<T extends string>(choices: T[], choice: T) {
	return choices.includes(choice) ? choices.filter((value) => value !== choice) : [...choices, choice];
}

function choiceStyle(selected: boolean) {
	return cn(
		"inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
		selected
			? "border-brand-primary/60 bg-brand-primary/10 text-foreground"
			: "border-foreground/15 text-foreground/75 hover:border-foreground/35 hover:text-foreground",
	);
}

export default function ExerciseSuggestionForm({
	exercises,
	workoutNames,
	children,
}: {
	exercises: ExerciseDefinition[];
	workoutNames: string[];
	children: (suggestions: WorkoutExerciseSuggestion[]) => ReactNode;
}) {
	const [muscles, setMuscles] = useState<WorkoutSuggestionMuscle[]>(() => {
		const targets = workoutNames.flatMap((name) => {
			const exercise = findWorkoutExercise(exercises, name);
			if (!exercise) return [];
			const muscle = workoutExerciseMuscle(exercise);
			return isWorkoutSuggestionMuscle(muscle) ? [muscle] : [];
		});
		return [...new Set(targets)];
	});
	const [equipment, setEquipment] = useState<Equipment[]>([]);
	const [note, setNote] = useState("");
	const [suggestions, setSuggestions] = useState<WorkoutExerciseSuggestion[] | null>(null);
	const [error, setError] = useState("");
	const [loading, setLoading] = useState(false);
	const request = useRef<AbortController | null>(null);
	const muscleTitleId = useId();
	useEffect(() => () => request.current?.abort(), []);

	function toggleMuscle(muscle: string) {
		if (loading || !isWorkoutSuggestionMuscle(muscle)) return;
		setMuscles((selected) => toggleChoice(selected, muscle));
	}

	async function generate(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (request.current) return;
		const controller = new AbortController();
		request.current = controller;
		setLoading(true);
		setError("");
		setSuggestions(null);

		const input: WorkoutExerciseSuggestionInput = {
			muscles,
			equipment,
			prompt: note.trim() || undefined,
			workoutNames: workoutNames.slice(0, 50),
		};

		try {
			const response = await fetch("/api/workout/exercise-suggestions", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(input),
				signal: controller.signal,
			});
			const result = await response.json();
			if (!response.ok) {
				setError(result.error || "Couldn't get suggestions. Try again or browse the library.");
				return;
			}
			setSuggestions(result.suggestions);
		} catch {
			if (!controller.signal.aborted) {
				setError("Couldn't get suggestions. Try again or browse the library.");
			}
		} finally {
			request.current = null;
			if (!controller.signal.aborted) setLoading(false);
		}
	}

	const hasSuggestions = Boolean(suggestions?.length);
	const equipmentSummary = equipment.length
		? EQUIPMENT_OPTIONS.filter(({ value }) => equipment.includes(value)).map(({ label }) => label).join(", ")
		: "Any equipment";

	return (
		<div className="space-y-3">
			{hasSuggestions ? (
				<div className="flex items-center justify-between gap-3 rounded-xl border border-foreground/10 px-3 py-2">
					<p className="text-xs text-foreground/75">
						<span className="block font-semibold text-foreground">{muscles.join(", ") || "AI chooses muscles"}</span>
						{equipmentSummary}
					</p>
					<button type="button" onClick={() => setSuggestions(null)} className="shrink-0 rounded-lg px-2 py-1.5 text-xs font-semibold text-brand-primary hover:bg-brand-primary/10">
						Edit choices
					</button>
				</div>
			) : (
				<form onSubmit={generate} className="space-y-3">
					<fieldset disabled={loading} className="min-w-0 space-y-3">
						<div role="group" aria-labelledby={muscleTitleId} className="space-y-2">
							<div className="flex items-center justify-between gap-2">
								<h3 id={muscleTitleId} className="text-sm font-semibold">Muscles to train</h3>
								{muscles.length > 0 && (
									<button type="button" onClick={() => setMuscles([])} className="rounded-md px-2 py-1 text-xs font-semibold text-foreground/65 hover:bg-foreground/5 hover:text-foreground">
										Clear muscles
									</button>
								)}
							</div>
							<VisualMuscleSelector
								mode="multi"
								dualView
								compact
								availableGroups={WORKOUT_SUGGESTION_MUSCLES}
								selectedMuscles={muscles}
								onToggleMuscle={toggleMuscle}
								className="py-2.5"
							/>
							<div className="flex flex-wrap items-start gap-x-2">
								<button type="button" aria-pressed={muscles.includes("Lats")} onClick={() => toggleMuscle("Lats")} className={choiceStyle(muscles.includes("Lats"))}>
									{muscles.includes("Lats") && <Check aria-hidden="true" className="size-3" />}
									Lats
								</button>
								<details className="flex-1">
									<summary className="w-fit cursor-pointer rounded-lg px-2 py-2.5 text-xs font-semibold text-foreground/70 hover:bg-foreground/5 hover:text-foreground">
										Choose by name
									</summary>
									<div className="flex flex-wrap gap-1.5 pt-1.5">
										{WORKOUT_SUGGESTION_MUSCLES.filter((muscle) => muscle !== "Lats").map((muscle) => (
											<button key={muscle} type="button" aria-pressed={muscles.includes(muscle)} onClick={() => toggleMuscle(muscle)} className={choiceStyle(muscles.includes(muscle))}>
												{muscle}
											</button>
										))}
									</div>
								</details>
							</div>
						</div>
						<fieldset className="space-y-2">
							<legend className="text-sm font-semibold">Available equipment</legend>
							<div className="flex flex-wrap gap-1.5">
								<button type="button" aria-pressed={equipment.length === 0} onClick={() => setEquipment([])} className={choiceStyle(equipment.length === 0)}>
									{equipment.length === 0 && <Check aria-hidden="true" className="size-3" />}
									Any equipment
								</button>
								{EQUIPMENT_OPTIONS.map(({ value, label }) => {
									const selected = equipment.includes(value);
									return (
										<button key={value} type="button" aria-pressed={selected} onClick={() => setEquipment((current) => toggleChoice(current, value))} className={choiceStyle(selected)}>
											{selected && <Check aria-hidden="true" className="size-3" />}
											{label}
										</button>
									);
								})}
							</div>
						</fieldset>
						<details>
							<summary className="w-fit cursor-pointer rounded-lg py-1.5 pr-2 text-xs font-semibold text-foreground/70 hover:text-foreground">
								Add a note (optional)
							</summary>
							<input
								aria-label="Optional note"
								value={note}
								onChange={(event) => setNote(event.target.value)}
								placeholder="e.g. Skip overhead movements"
								maxLength={240}
								className="mt-1 w-full rounded-xl border border-foreground/15 bg-foreground/5 px-3 py-2.5 text-sm outline-none placeholder:text-foreground/45 focus:border-brand-primary"
							/>
						</details>
					</fieldset>
					<button type="submit" disabled={loading} className={pickerPrimaryButton}>
						{loading ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : <Sparkles aria-hidden="true" className="size-4" />}
						{loading ? "Finding exercises…" : "Suggest exercises"}
					</button>
				</form>
			)}
			{loading && <p role="status" className="sr-only">Finding exercises</p>}
			{error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
			{suggestions && (
				<div aria-live="polite">
					{hasSuggestions
						? children(suggestions)
						: <p className="text-sm text-foreground/65">No exercises matched. Try different muscles or equipment, or browse the library.</p>}
				</div>
			)}
		</div>
	);
}
