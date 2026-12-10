"use client";

import {
	WorkoutExerciseDialog,
	WorkoutExerciseRow,
} from "@/components/workout/WorkoutExercisePicker";
import type { ExerciseDefinition } from "@/types/workout";

interface ExerciseSwapModalProps {
	currentName: string;
	alternatives: ExerciseDefinition[];
	onClose: () => void;
	onSwap: (name: string) => void;
}

export default function ExerciseSwapModal({
	currentName,
	alternatives,
	onClose,
	onSwap,
}: ExerciseSwapModalProps) {
	return (
		<WorkoutExerciseDialog
			title="Swap exercise"
			description={currentName}
			className="max-w-md"
			onClose={onClose}>
			<div className="space-y-2">
				{alternatives.map((exercise) => (
					<WorkoutExerciseRow
						key={exercise.name}
						name={exercise.name}
						definition={exercise}
						action="swap"
						onClick={() => onSwap(exercise.name)}
					/>
				))}
			</div>
		</WorkoutExerciseDialog>
	);
}
