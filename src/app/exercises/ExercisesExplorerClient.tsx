"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { GlassCard } from "@/components/ui/GlassCard";
import {
	Search,
	X,
	Dumbbell,
	ArrowUpRight,
	Trophy,
	Flame,
	BarChart3,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ExplorerExerciseItem } from "@/app/actions/exercises";
import { VisualMuscleSelector } from "@/components/ui/VisualMuscleSelector";

interface ExercisesExplorerClientProps {
	initialExercises: ExplorerExerciseItem[];
}

export function ExercisesExplorerClient({
	initialExercises,
}: ExercisesExplorerClientProps) {
	const [searchQuery, setSearchQuery] = useState("");
	const [selectedMuscle, setSelectedMuscle] = useState<string>("All");
	const [onlyLogged, setOnlyLogged] = useState(false);
	const [showVisualModel, setShowVisualModel] = useState(false);

	// Extract unique muscle groups with count
	const muscleGroups = useMemo(() => {
		const counts: Record<string, number> = {};
		initialExercises.forEach((ex) => {
			const group = ex.muscleGroup || "Other";
			counts[group] = (counts[group] || 0) + 1;
		});

		const sorted = Object.keys(counts).sort((a, b) => a.localeCompare(b));
		return [
			{ name: "All", count: initialExercises.length },
			...sorted.map((name) => ({ name, count: counts[name] })),
		];
	}, [initialExercises]);

	const groupCountsMap = useMemo(() => {
		const map: Record<string, number> = {};
		initialExercises.forEach((ex) => {
			const g = ex.muscleGroup || "Other";
			map[g] = (map[g] || 0) + 1;
		});
		return map;
	}, [initialExercises]);

	// Filtered exercises
	const filteredExercises = useMemo(() => {
		const query = searchQuery.trim().toLowerCase();
		return initialExercises.filter((ex) => {
			const matchesMuscle =
				selectedMuscle === "All" ||
				ex.muscleGroup.toLowerCase() === selectedMuscle.toLowerCase();
			const matchesQuery =
				!query ||
				ex.name.toLowerCase().includes(query) ||
				ex.muscleGroup.toLowerCase().includes(query);
			const matchesLogged = !onlyLogged || ex.hasLogged;

			return matchesMuscle && matchesQuery && matchesLogged;
		});
	}, [initialExercises, searchQuery, selectedMuscle, onlyLogged]);

	const loggedCount = useMemo(() => {
		return initialExercises.filter((e) => e.hasLogged).length;
	}, [initialExercises]);

	return (
		<div className="space-y-6">
			{/* Top Hub Navigation: Muscle Analytics vs Exercise Library */}
			<div className="flex items-center justify-between border-b border-foreground/[0.06] pb-3">
				<div className="flex items-center gap-2">
					<Link
						href="/muscle-groups"
						className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-foreground/50 hover:text-foreground hover:bg-foreground/5 transition-all">
						<BarChart3 className="w-3.5 h-3.5" />
						<span>Muscle Analytics</span>
					</Link>
					<div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-brand-primary/15 text-brand-primary border border-brand-primary/25 shadow-xs">
						<Dumbbell className="w-3.5 h-3.5" />
						<span>Exercise Explorer</span>
					</div>
				</div>

				<span className="text-[11px] font-semibold text-foreground/40 hidden sm:inline">
					{initialExercises.length} Movements in Library
				</span>
			</div>

			{/* Search & Quick Filter Controls */}
			<div className="space-y-3">
				<div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
					{/* Search input */}
					<div className="relative flex-1">
						<Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/40" />
						<input
							type="text"
							placeholder="Search exercises by name, muscle..."
							value={searchQuery}
							onChange={(e) => setSearchQuery(e.target.value)}
							className="w-full bg-foreground/[0.03] border border-foreground/10 rounded-2xl pl-10 pr-9 py-3 text-sm text-foreground font-medium outline-none focus:border-brand-primary transition-all placeholder:text-foreground/30"
						/>
						{searchQuery && (
							<button
								type="button"
								onClick={() => setSearchQuery("")}
								className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-foreground/40 hover:text-foreground cursor-pointer">
								<X className="w-3.5 h-3.5" />
							</button>
						)}
					</div>

					{/* "My Logged PRs" Toggle */}
					<button
						type="button"
						onClick={() => setOnlyLogged(!onlyLogged)}
						className={cn(
							"px-4 py-3 rounded-2xl text-xs font-bold border transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer",
							onlyLogged
								? "bg-brand-primary text-black border-brand-primary shadow-xs"
								: "bg-foreground/[0.03] border-foreground/10 text-foreground/70 hover:text-foreground hover:bg-foreground/[0.06]",
						)}>
						<Trophy className={cn("w-3.5 h-3.5", onlyLogged ? "text-black" : "text-brand-primary")} />
						<span>With PRs Only ({loggedCount})</span>
					</button>

					{/* Visual Anatomy Toggle */}
					<button
						type="button"
						onClick={() => setShowVisualModel(!showVisualModel)}
						className={cn(
							"px-4 py-3 rounded-2xl text-xs font-bold border transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer",
							showVisualModel
								? "bg-brand-primary text-black border-brand-primary shadow-xs"
								: "bg-foreground/[0.03] border-foreground/10 text-foreground/70 hover:text-foreground hover:bg-foreground/[0.06]",
						)}>
						<Dumbbell className="w-3.5 h-3.5" />
						<span>{showVisualModel ? "Hide Anatomy" : "Visual Anatomy"}</span>
					</button>
				</div>

				{/* Collapsible Visual Muscle Selector */}
				{showVisualModel && (
					<div className="animate-in fade-in slide-in-from-top-3 duration-300">
						<VisualMuscleSelector
							selectedMuscle={selectedMuscle}
							onSelectMuscle={setSelectedMuscle}
							availableGroups={muscleGroups.map((g) => g.name)}
							groupCounts={groupCountsMap}
							dualView
						/>
					</div>
				)}

				{/* Muscle Group Horizontal Pill Strip */}
				<div className="flex overflow-x-auto gap-1.5 pb-1 no-scrollbar">
					{muscleGroups.map((mg) => {
						const isSelected = selectedMuscle === mg.name;
						return (
							<button
								key={mg.name}
								type="button"
								onClick={() => setSelectedMuscle(mg.name)}
								className={cn(
									"px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all border flex items-center gap-1.5 shrink-0 cursor-pointer",
									isSelected
										? "bg-brand-primary/15 border-brand-primary/40 text-brand-primary shadow-xs"
										: "bg-foreground/[0.02] border-foreground/5 text-foreground/60 hover:text-foreground hover:bg-foreground/[0.05]",
								)}>
								<span>{mg.name}</span>
								<span
									className={cn(
										"text-[10px] tabular-nums font-semibold px-1.5 py-0.2 rounded-full",
										isSelected
											? "bg-brand-primary/20 text-brand-primary"
											: "bg-foreground/5 text-foreground/35",
									)}>
									{mg.count}
								</span>
							</button>
						);
					})}
				</div>
			</div>

			{/* Results Count & Current Filter Context */}
			<div className="flex items-center justify-between text-xs text-foreground/40 px-1">
				<span>
					Showing <span className="text-foreground font-semibold">{filteredExercises.length}</span>{" "}
					exercises {selectedMuscle !== "All" && `in ${selectedMuscle}`}
				</span>
				{(searchQuery || selectedMuscle !== "All" || onlyLogged) && (
					<button
						type="button"
						onClick={() => {
							setSearchQuery("");
							setSelectedMuscle("All");
							setOnlyLogged(false);
						}}
						className="text-brand-primary hover:underline font-semibold cursor-pointer">
						Reset filters
					</button>
				)}
			</div>

			{/* Exercise Cards Grid */}
			{filteredExercises.length === 0 ? (
				<GlassCard className="flex flex-col items-center justify-center py-16 text-center border-dashed border-foreground/15">
					<div className="w-12 h-12 rounded-2xl bg-foreground/5 flex items-center justify-center mb-3 text-foreground/30">
						<Dumbbell className="w-6 h-6" />
					</div>
					<p className="text-sm font-bold text-foreground/70">
						No exercises found
					</p>
					<p className="text-xs text-foreground/40 mt-1 max-w-sm">
						{searchQuery
							? `No movements matching "${searchQuery}". Try a different keyword or reset filters.`
							: "No logged exercises match the selected filter."}
					</p>
				</GlassCard>
			) : (
				<div className="grid grid-cols-1 md:grid-cols-2 gap-3">
					{filteredExercises.map((exercise) => {
						const timelineHref = `/analytics/exercise-timeline?exercise=${encodeURIComponent(exercise.name)}`;

						return (
							<Link
								key={exercise.id}
								href={timelineHref}
								className="block group">
								<GlassCard className="p-4 border-foreground/10 hover:border-brand-primary/30 hover:bg-foreground/[0.04] transition-all duration-300 flex flex-col justify-between gap-3 h-full group-hover:scale-[1.008] active:scale-[0.99]">
									{/* Top: Icon + Name + Muscle Tag */}
									<div className="flex items-start justify-between gap-3">
										<div className="flex items-start gap-3 min-w-0 flex-1">
											<div className="w-11 h-11 rounded-xl bg-brand-primary/10 border border-brand-primary/20 flex items-center justify-center text-brand-primary shrink-0 group-hover:scale-105 transition-transform">
												<Dumbbell className="w-5 h-5" />
											</div>

											<div className="min-w-0 flex-1">
												<h3 className="text-sm font-bold text-foreground group-hover:text-brand-primary transition-colors truncate block">
													{exercise.name}
												</h3>
												<div className="flex items-center gap-1.5 flex-wrap mt-1">
													<span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-foreground/5 text-foreground/60 border border-foreground/5">
														{exercise.muscleGroup}
													</span>
													{exercise.isCustom && (
														<span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-foreground/10 text-foreground/50">
															Custom
														</span>
													)}
												</div>
											</div>
										</div>

										<div className="w-7 h-7 rounded-lg bg-foreground/5 group-hover:bg-brand-primary group-hover:text-black flex items-center justify-center text-foreground/30 transition-all shrink-0">
											<ArrowUpRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
										</div>
									</div>

									{/* Bottom: PR Status & Direct Timeline Prompt */}
									<div className="pt-2 border-t border-foreground/5 flex items-center justify-between text-xs">
										{exercise.hasLogged && exercise.prWeight ? (
											<div className="flex items-center gap-1.5 text-brand-primary font-bold text-[11px]">
												<Flame className="w-3.5 h-3.5 fill-current" />
												<span>
													PR: {exercise.prWeight}kg
													{exercise.prReps ? ` × ${exercise.prReps}` : ""}
												</span>
											</div>
										) : (
											<span className="text-[11px] text-foreground/30 font-medium">
												No logs recorded yet
											</span>
										)}

										<span className="text-[10px] font-bold uppercase tracking-wider text-foreground/40 group-hover:text-brand-primary transition-colors flex items-center gap-1">
											<span>Explore Timeline</span>
											<ArrowUpRight className="w-3 h-3" />
										</span>
									</div>
								</GlassCard>
							</Link>
						);
					})}
				</div>
			)}
		</div>
	);
}
