"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeftRight, Check, Plus, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
	exerciseNameKey,
	searchWorkoutExercises,
	workoutExerciseDetails,
	workoutExerciseMuscle,
	workoutMuscleFilters,
} from "@/lib/workout-exercises";
import type { ExerciseDefinition } from "@/types/workout";

export const pickerPrimaryButton =
	"inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-primary px-4 py-2 text-sm font-bold text-black transition-colors hover:bg-brand-primary/85 disabled:opacity-50";

export function WorkoutExerciseDialog({
	title,
	description,
	children,
	footer,
	className,
	showLibrary,
	onToggleLibrary,
	onClose,
}: {
	title: string;
	description?: string;
	children: ReactNode;
	footer?: ReactNode;
	className?: string;
	showLibrary?: boolean;
	onToggleLibrary?: () => void;
	onClose: () => void;
}) {
	const dialog = useRef<HTMLDialogElement>(null);
	const titleId = useId();

	useEffect(() => {
		const element = dialog.current;
		element?.showModal();
		return () => element?.close();
	}, []);

	return (
		<dialog
			ref={dialog}
			aria-labelledby={titleId}
			onCancel={(event) => {
				event.preventDefault();
				onClose();
			}}
			onClick={(event) => {
				if (event.target === event.currentTarget) onClose();
			}}
			className={cn(
				"fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-xl overflow-hidden rounded-2xl border border-foreground/10 bg-background p-0 text-foreground shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm sm:max-h-[85dvh]",
				className,
			)}>
			<div className="flex max-h-[90dvh] flex-col sm:max-h-[85dvh]">
				<header className="flex shrink-0 items-start justify-between gap-3 border-b border-foreground/10 px-4 py-4 sm:px-6">
					<div className="min-w-0">
						<h2 id={titleId} className="text-lg font-black tracking-tight">{title}</h2>
						{description && <p className="mt-0.5 text-sm text-foreground/65">{description}</p>}
					</div>
					<div className="flex shrink-0 items-center gap-1">
						{onToggleLibrary && (
							<button type="button" onClick={onToggleLibrary} className="rounded-lg px-2 py-2 text-xs font-semibold text-foreground/70 hover:bg-foreground/5 hover:text-foreground">
								{showLibrary ? "Back to AI" : "Browse library"}
							</button>
						)}
						<button type="button" autoFocus aria-label="Close" onClick={onClose} className="-mr-1 rounded-lg p-2 text-foreground/60 hover:bg-foreground/10 hover:text-foreground">
							<X aria-hidden="true" className="size-5" />
						</button>
					</div>
				</header>
				<div className="min-h-0 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
					{children}
				</div>
				{footer && (
					<footer className="flex shrink-0 items-center justify-end gap-3 border-t border-foreground/10 px-4 py-3 sm:px-6">
						{footer}
					</footer>
				)}
			</div>
		</dialog>
	);
}

export function WorkoutExerciseRow({
	name,
	definition,
	reason,
	secondaryMuscle,
	action,
	onClick,
}: {
	name: string;
	definition?: ExerciseDefinition;
	reason?: string;
	secondaryMuscle?: string;
	action: "add" | "remove" | "selected" | "swap";
	onClick: () => void;
}) {
	const Icon = { add: Plus, remove: X, selected: Check, swap: ArrowLeftRight }[action];
	const actionLabel = { add: "Add", remove: "Remove", selected: "Remove", swap: "Swap to" }[action];
	const details = definition ? workoutExerciseDetails(definition) : "";
	return (
		<button
			type="button"
			aria-label={`${actionLabel} ${name}`}
			aria-pressed={action === "selected" ? true : action === "add" ? false : undefined}
			onClick={onClick}
			className={cn(
				"flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
				action === "selected" ? "border-brand-primary/40 bg-brand-primary/10" : "border-foreground/10 hover:border-brand-primary/50 hover:bg-brand-primary/5",
			)}>
			<span className="min-w-0">
				<span className="block text-sm font-semibold">{name}</span>
				{details && (
					<span className="mt-0.5 block text-xs text-foreground/65">
						{details}{secondaryMuscle ? ` · Also works ${secondaryMuscle.toLowerCase()}` : ""}
					</span>
				)}
				{reason && <span className="mt-1 block text-xs text-foreground/75">{reason}</span>}
			</span>
			<Icon aria-hidden="true" className={cn("size-4 shrink-0", action === "remove" ? "text-foreground/55" : "text-brand-primary")} />
		</button>
	);
}

const PAGE_SIZE = 10;

export function WorkoutExerciseLibrary({
	exercises,
	selectedKeys,
	onSelect,
}: {
	exercises: ExerciseDefinition[];
	selectedKeys: ReadonlySet<string>;
	onSelect: (name: string) => void;
}) {
	const [query, setQuery] = useState("");
	const [muscle, setMuscle] = useState("");
	const [limit, setLimit] = useState(PAGE_SIZE);
	const filters = useMemo(() => workoutMuscleFilters(exercises), [exercises]);
	const results = useMemo(() => searchWorkoutExercises(exercises, query, muscle), [exercises, query, muscle]);

	return (
		<div className="space-y-3">
			<div className="flex flex-wrap gap-2">
				<label className="relative flex min-w-[12rem] flex-1 items-center">
					<Search aria-hidden="true" className="pointer-events-none absolute left-3 size-4 text-foreground/50" />
					<span className="sr-only">Search exercise library</span>
					<input
						type="search"
						value={query}
						onChange={(event) => {
							setQuery(event.target.value);
							setLimit(PAGE_SIZE);
						}}
						placeholder="Search by name or equipment"
						className="min-w-0 w-full rounded-xl border border-foreground/15 bg-foreground/5 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-brand-primary"
					/>
				</label>
				<label>
					<span className="sr-only">Filter by muscle</span>
					<select
						value={muscle}
						onChange={(event) => {
							setMuscle(event.target.value);
							setLimit(PAGE_SIZE);
						}}
						className="h-full min-h-10 rounded-xl border border-foreground/15 bg-background px-3 text-sm">
						<option value="">All muscles</option>
						{filters.map((group) => <option key={group}>{group}</option>)}
					</select>
				</label>
			</div>
			<div className="space-y-1.5">
				{results.slice(0, limit).map((exercise) => (
					<WorkoutExerciseRow
						key={exercise.id || exercise.name}
						name={exercise.name}
						definition={exercise}
						secondaryMuscle={muscle && workoutExerciseMuscle(exercise) !== muscle ? muscle : undefined}
						action={selectedKeys.has(exerciseNameKey(exercise.name)) ? "selected" : "add"}
						onClick={() => onSelect(exercise.name)}
					/>
				))}
				{results.length === 0 && <p className="py-4 text-sm text-foreground/65">No matches. Try a different search or muscle.</p>}
			</div>
			{results.length > limit && (
				<button type="button" onClick={() => setLimit(limit + PAGE_SIZE)} className="rounded-lg border border-foreground/15 px-3 py-2 text-sm font-semibold hover:bg-foreground/5">
					Show more ({results.length - limit})
				</button>
			)}
		</div>
	);
}
