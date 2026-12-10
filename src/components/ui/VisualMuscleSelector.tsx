"use client";

import React, { useState, useMemo, useCallback } from "react";
import Model, {
	ModelType,
	MuscleType,
	type Muscle,
	type IMuscleStats,
	type IExerciseData,
} from "react-body-highlighter";
import { cn } from "@/lib/utils";

// Mapping from highlighter polygon to canonical app categories
export function mapPolygonToCategory(
	muscle: Muscle,
	availableGroups?: readonly string[],
): string {
	const normalizedAvailable = (availableGroups || []).map((g) => ({
		raw: g,
		lower: g.toLowerCase().trim(),
	}));

	const findMatch = (...candidates: string[]): string | null => {
		for (const cand of candidates) {
			const match = normalizedAvailable.find(
				(a) => a.lower === cand.toLowerCase(),
			);
			if (match) return match.raw;
		}
		return null;
	};

	switch (muscle) {
		case MuscleType.CHEST:
			return findMatch("Chest") || "Chest";

		case MuscleType.FRONT_DELTOIDS:
		case MuscleType.BACK_DELTOIDS:
		case MuscleType.NECK:
			return findMatch("Shoulders", "Shoulder", "Delts") || "Shoulders";

		case MuscleType.BICEPS:
			return findMatch("Biceps", "Arms") || "Arms";

		case MuscleType.TRICEPS:
			return findMatch("Triceps", "Arms") || "Arms";

		case MuscleType.FOREARM:
			return findMatch("Forearms", "Forearm", "Arms") || "Arms";

		case MuscleType.ABS:
			return findMatch("Abs", "Core", "Abdominals") || "Core";
		case MuscleType.OBLIQUES:
			return findMatch("Obliques", "Core", "Abs", "Abdominals") || "Core";

		case MuscleType.UPPER_BACK:
			return findMatch("Upper Back", "Lats", "Back") || "Upper Back";
		case MuscleType.LOWER_BACK:
			return findMatch("Lower Back", "Back") || "Lower Back";
		case MuscleType.TRAPEZIUS:
			return findMatch("Traps", "Back") || "Traps";

		case MuscleType.QUADRICEPS:
			return findMatch("Quads", "Legs") || "Legs";
		case MuscleType.ABDUCTOR:
			return findMatch("Adductors", "Quads", "Legs") || "Legs";
		case MuscleType.ABDUCTORS:
			return findMatch("Glutes", "Quads", "Legs") || "Legs";

		case MuscleType.HAMSTRING:
			return findMatch("Hamstrings", "Legs") || "Legs";

		case MuscleType.GLUTEAL:
			return findMatch("Glutes", "Legs") || "Legs";

		case MuscleType.CALVES:
		case MuscleType.LEFT_SOLEUS:
		case MuscleType.RIGHT_SOLEUS:
			return findMatch("Calves", "Legs") || "Legs";

		default:
			return "Other";
	}
}

// Reverse mapping: from an app category to all polygons that should light up
export function mapCategoryToPolygons(category: string): Muscle[] {
	const cat = category.toLowerCase().trim();
	switch (cat) {
		case "chest":
			return [MuscleType.CHEST];

		case "shoulders":
		case "shoulder":
		case "delts":
			return [MuscleType.FRONT_DELTOIDS, MuscleType.BACK_DELTOIDS];

		case "back":
			return [
				MuscleType.UPPER_BACK,
				MuscleType.LOWER_BACK,
				MuscleType.TRAPEZIUS,
			];

		case "lats":
		case "upper back":
			return [MuscleType.UPPER_BACK];

		case "lower back":
			return [MuscleType.LOWER_BACK];

		case "traps":
			return [MuscleType.TRAPEZIUS];

		case "arms":
		case "arm":
			return [MuscleType.BICEPS, MuscleType.TRICEPS, MuscleType.FOREARM];

		case "biceps":
		case "bicep":
			return [MuscleType.BICEPS];

		case "triceps":
		case "tricep":
			return [MuscleType.TRICEPS];

		case "forearms":
		case "forearm":
			return [MuscleType.FOREARM];

		case "core":
			return [MuscleType.ABS, MuscleType.OBLIQUES];

		case "abs":
		case "abdominals":
			return [MuscleType.ABS];

		case "obliques":
			return [MuscleType.OBLIQUES];

		case "legs":
		case "leg":
			return [
				MuscleType.QUADRICEPS,
				MuscleType.HAMSTRING,
				MuscleType.GLUTEAL,
				MuscleType.CALVES,
				MuscleType.ABDUCTOR,
				MuscleType.ABDUCTORS,
				MuscleType.LEFT_SOLEUS,
				MuscleType.RIGHT_SOLEUS,
			];

		case "quads":
		case "quadriceps":
			return [MuscleType.QUADRICEPS];

		case "adductors":
			return [MuscleType.ABDUCTOR];

		case "hamstrings":
		case "hamstring":
			return [MuscleType.HAMSTRING];

		case "glutes":
		case "gluteal":
			return [MuscleType.GLUTEAL, MuscleType.ABDUCTORS];

		case "calves":
			return [
				MuscleType.CALVES,
				MuscleType.LEFT_SOLEUS,
				MuscleType.RIGHT_SOLEUS,
			];

		default:
			return [];
	}
}

export interface VisualMuscleSelectorProps {
	/** Currently selected muscle category in single-select mode */
	selectedMuscle?: string;
	/** Callback for single-select mode */
	onSelectMuscle?: (muscle: string) => void;
	/** Currently selected muscle categories in multi-select mode */
	selectedMuscles?: string[];
	/** Callback for multi-select mode */
	onToggleMuscle?: (muscle: string) => void;
	/** List of available categories in the current view to bias mapping */
	availableGroups?: readonly string[];
	/** Selection mode: single or multi */
	mode?: "single" | "multi";
	/** Whether to display compact sizing (e.g. inside modals) */
	compact?: boolean;
	/** Whether to render side-by-side dual front/back view when container permits */
	dualView?: boolean;
	/** Custom CSS classes */
	className?: string;
	/** Optional helper text or counts per group */
	groupCounts?: Record<string, number>;
}

export function VisualMuscleSelector({
	selectedMuscle = "All",
	onSelectMuscle,
	selectedMuscles = [],
	onToggleMuscle,
	availableGroups,
	mode = "single",
	compact = false,
	dualView = false,
	className,
	groupCounts,
}: VisualMuscleSelectorProps) {
	const [activeView, setActiveView] = useState<"anterior" | "posterior">(
		"anterior",
	);
	// Compute which polygons should be illuminated
	const highlightedData = useMemo<IExerciseData[]>(() => {
		const categories =
			mode === "multi"
				? selectedMuscles
				: selectedMuscle && selectedMuscle !== "All"
					? [selectedMuscle]
					: [];

		const polygonsToHighlight = new Set<Muscle>();
		categories.forEach((cat) => {
			const polys = mapCategoryToPolygons(cat);
			polys.forEach((p) => polygonsToHighlight.add(p));
		});

		if (polygonsToHighlight.size === 0) return [];

		return [
			{
				name: "Selected",
				muscles: Array.from(polygonsToHighlight),
				frequency: 1,
			},
		];
	}, [mode, selectedMuscle, selectedMuscles]);

	const handleMuscleClick = useCallback(
		({ muscle }: IMuscleStats) => {
			const category = mapPolygonToCategory(muscle, availableGroups);
			if (mode === "single") {
				if (onSelectMuscle) {
					// Clicking the already-selected muscle clears back to "All"
					if (
						selectedMuscle &&
						selectedMuscle.toLowerCase() === category.toLowerCase()
					) {
						onSelectMuscle("All");
					} else {
						onSelectMuscle(category);
					}
				}
			} else {
				if (onToggleMuscle) {
					onToggleMuscle(category);
				}
			}
		},
		[availableGroups, mode, onSelectMuscle, onToggleMuscle, selectedMuscle],
	);

	const modelStyle = useMemo<React.CSSProperties>(
		() => ({
			width: compact ? (dualView ? "106px" : "140px") : "180px",
			maxWidth: "100%",
			padding: "0.25rem",
			filter: "drop-shadow(0 4px 12px rgba(0, 0, 0, 0.25))",
		}),
		[compact, dualView],
	);

	// In dark mode we use subtle white/slate; in light mode subtle neutral
	const bodyColor = "rgba(148, 163, 184, 0.25)";
	// Brand accent (orange-500 default or theme accent)
	const highlightedColors = ["#f97316"];

	const renderModelView = (type: "anterior" | "posterior", label: string) => (
		<div className="flex min-w-0 flex-col items-center">
			<span className="text-[10px] font-bold uppercase tracking-widest text-foreground/40 mb-1">
				{label}
			</span>
			<div className="relative group max-w-full cursor-pointer transition-transform hover:scale-[1.02]">
				<Model
					type={type === "anterior" ? ModelType.ANTERIOR : ModelType.POSTERIOR}
					data={highlightedData}
					bodyColor={bodyColor}
					highlightedColors={highlightedColors}
					onClick={handleMuscleClick}
					style={modelStyle}
				/>
			</div>
		</div>
	);

	// Current selection feedback
	const activeCategoryLabel = useMemo(() => {
		if (mode === "single") {
			if (!selectedMuscle || selectedMuscle === "All") {
				return "Tap any muscle to filter";
			}
			const count = groupCounts?.[selectedMuscle];
			return `${selectedMuscle}${count !== undefined ? ` (${count} exercises)` : ""}`;
		} else {
			if (selectedMuscles.length === 0) {
				return "Tap muscles to select";
			}
			return `Selected: ${selectedMuscles.join(", ")}`;
		}
	}, [mode, selectedMuscle, selectedMuscles, groupCounts]);

	return (
		<div
			className={cn(
				"flex flex-col items-center rounded-2xl border border-foreground/10 bg-foreground/[0.02] p-4 transition-all",
				className,
			)}>
			{/* Segmented Front / Back toggle (when not dualView) */}
			{!dualView && (
				<div className="flex items-center gap-1 p-1 rounded-full bg-foreground/5 border border-foreground/10 mb-3">
					<button
						type="button"
						onClick={() => setActiveView("anterior")}
						className={cn(
							"px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-[0.18em] transition-all cursor-pointer",
							activeView === "anterior"
								? "bg-brand-primary text-black shadow-xs"
								: "text-foreground/50 hover:text-foreground",
						)}>
						Front
					</button>
					<button
						type="button"
						onClick={() => setActiveView("posterior")}
						className={cn(
							"px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-[0.18em] transition-all cursor-pointer",
							activeView === "posterior"
								? "bg-brand-primary text-black shadow-xs"
								: "text-foreground/50 hover:text-foreground",
						)}>
						Back
					</button>
				</div>
			)}

			{/* Models Container */}
			<div
				className={cn(
					"items-center justify-center w-full",
					dualView && compact ? "grid grid-cols-2 gap-2" : "flex gap-6",
					dualView ? "flex-row flex-wrap" : "flex-col",
				)}>
				{dualView ? (
					<>
						{renderModelView("anterior", "Front")}
						{renderModelView("posterior", "Back")}
					</>
				) : (
					renderModelView(
						activeView,
						activeView === "anterior" ? "Front View" : "Back View",
					)
				)}
			</div>

			{/* Caption / Interactive status */}
			<div className="mt-3 flex items-center justify-center gap-2">
				<span className="w-1.5 h-1.5 rounded-full bg-brand-primary animate-pulse" />
				<span className="text-center text-[11px] font-bold text-foreground/70 uppercase tracking-wider" aria-live={mode === "multi" ? "polite" : undefined}>
					{activeCategoryLabel}
				</span>
			</div>
		</div>
	);
}

export default VisualMuscleSelector;
