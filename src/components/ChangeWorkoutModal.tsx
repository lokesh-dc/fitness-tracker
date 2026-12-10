"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import ExerciseSuggestionForm from "@/components/workout/ExerciseSuggestionForm";
import {
	WorkoutExerciseDialog,
	WorkoutExerciseLibrary,
	WorkoutExerciseRow,
	pickerPrimaryButton,
} from "@/components/workout/WorkoutExercisePicker";
import { exerciseNameKey, findWorkoutExercise } from "@/lib/workout-exercises";
import type { ExerciseDefinition } from "@/types/workout";

interface ChangeWorkoutModalProps {
	exercises: ExerciseDefinition[];
	preSelectedExerciseNames: string[];
	hasPlannedWorkout?: boolean;
	onClose: () => void;
	onConfirm: (selectedExercises: string[]) => Promise<void>;
}

export default function ChangeWorkoutModal({
	exercises,
	preSelectedExerciseNames,
	hasPlannedWorkout = false,
	onClose,
	onConfirm,
}: ChangeWorkoutModalProps) {
	const [selectedNames, setSelectedNames] = useState(preSelectedExerciseNames);
	const [showLibrary, setShowLibrary] = useState(false);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState("");
	const selectedKeys = new Set(selectedNames.map(exerciseNameKey));

	function toggle(name: string) {
		const key = exerciseNameKey(name);
		setSelectedNames((current) => current.some((selected) => exerciseNameKey(selected) === key)
			? current.filter((selected) => exerciseNameKey(selected) !== key)
			: [...current, name]);
	}

	async function confirm() {
		if (saving) return;
		setSaving(true);
		setError("");
		try {
			await onConfirm(selectedNames);
			onClose();
		} catch {
			setError("Couldn't update your workout. Try again.");
			setSaving(false);
		}
	}

	const confirmLabel = selectedNames.length
		? `Update workout (${selectedNames.length})`
		: hasPlannedWorkout ? "Reset to planned workout" : "Clear today's workout";

	return (
		<WorkoutExerciseDialog
			title={preSelectedExerciseNames.length ? "Change exercises" : "Build today's workout"}
			showLibrary={showLibrary}
			onToggleLibrary={() => { if (!saving) setShowLibrary(!showLibrary); }}
			onClose={() => { if (!saving) onClose(); }}
			footer={
				<>
					{selectedNames.length > 0 && (
						<button type="button" disabled={saving} onClick={() => setSelectedNames([])} className="mr-auto rounded-lg px-2 py-2 text-sm font-semibold text-foreground/65 hover:text-foreground">
							Clear selection
						</button>
					)}
					<button type="button" disabled={saving} onClick={confirm} className={pickerPrimaryButton}>
						{saving && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
						{saving ? "Updating…" : confirmLabel}
					</button>
				</>
			}>
			<fieldset disabled={saving} className="min-w-0 space-y-5">
				<section className="space-y-3" aria-label="Build your workout">
					<div hidden={showLibrary}>
						<ExerciseSuggestionForm exercises={exercises} workoutNames={preSelectedExerciseNames}>
							{(suggestions) => {
								const available = suggestions.flatMap(({ name, reason }) => {
									const exercise = findWorkoutExercise(exercises, name);
									return exercise ? [{ exercise, reason }] : [];
								});
								if (available.length === 0) {
									return <p className="text-sm text-foreground/65">The library has changed. Try generating again.</p>;
								}
								return (
									<div className="space-y-2">
										<div className="flex flex-wrap items-center justify-between gap-2">
											<p className="text-xs font-semibold text-foreground/65">Tap an exercise to add or remove it.</p>
											<button type="button" onClick={() => setSelectedNames(available.map(({ exercise }) => exercise.name))} className="rounded-lg border border-brand-primary/30 px-2.5 py-1.5 text-xs font-bold text-brand-primary hover:bg-brand-primary/10">
												Use suggested lineup
											</button>
										</div>
										{available.map(({ exercise, reason }) => (
											<WorkoutExerciseRow
												key={exercise.name}
												name={exercise.name}
												definition={exercise}
												reason={reason}
												action={selectedKeys.has(exerciseNameKey(exercise.name)) ? "selected" : "add"}
												onClick={() => toggle(exercise.name)}
											/>
										))}
									</div>
								);
							}}
						</ExerciseSuggestionForm>
					</div>
					{showLibrary && <WorkoutExerciseLibrary exercises={exercises} selectedKeys={selectedKeys} onSelect={toggle} />}
				</section>
				{selectedNames.length > 0 && (
					<section className="space-y-2 border-t border-foreground/10 pt-4" aria-label="Your selected exercises">
						<h3 className="text-sm font-black">Your workout <span className="font-medium text-foreground/60">({selectedNames.length})</span></h3>
						{selectedNames.map((name, index) => (
							<WorkoutExerciseRow key={`${name}-${index}`} name={name} definition={findWorkoutExercise(exercises, name)} action="remove" onClick={() => toggle(name)} />
						))}
					</section>
				)}
			</fieldset>
			{error && <p role="alert" className="text-sm text-rose-500">{error}</p>}
		</WorkoutExerciseDialog>
	);
}
