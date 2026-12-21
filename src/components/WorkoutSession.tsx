"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
	saveWorkoutSession,
	saveBodyWeight,
	saveSingleExerciseLog,
	getLastExerciseSetsBulk,
	type LastExerciseSets,
} from "@/app/actions/logs";
import {
	saveCustomWorkoutPlan,
	deleteCustomWorkoutPlan,
} from "@/app/actions/custom-workout";
import {
	type Exercise,
	type ExerciseDefinition,
	type WorkoutTemplate,
	type WorkoutLog,
	type WorkoutMode,
} from "@/types/workout";
import { format } from "date-fns";
import {
	Loader2,
	Plus,
	Trash2,
	Trophy,
	ChevronLeft,
	ChevronUp,
	ChevronDown,
	Save,
	CheckCircle2,
	ArrowRight,
	Edit2,
	Dumbbell,
	Play,
	RefreshCw,
	SkipForward,
	XCircle,
	ArrowLeftRight,
} from "lucide-react";
import { GlassCard } from "./ui/GlassCard";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { WorkoutCelebration } from "./WorkoutCelebration";
import { useRestTimer } from "@/hooks/useRestTimer";
import { RestTimerBar } from "./RestTimerBar";
import { WarmupSetsPanel } from "./WarmupSetsPanel";
import { MobilityWarmupPanel } from "./workout/MobilityWarmupPanel";
import {
	resolveMovements,
	type MobilityMovement,
} from "@/lib/mobility-warmup-data";
import { useSessionStats } from "@/hooks/useSessionStats";
import { PRsFeedDisplay } from "./workout/PRsFeedDisplay";
import PageWithSidebar from "./layout/PageWithSidebar";
import { requestNotificationPermission } from "@/lib/notifications";
import { ExerciseHistoryCard } from "./workout/ExerciseHistoryCard";
import PlateauModal, { type PlateauProgression } from "./workout/PlateauModal";
import type { ExerciseHistorySession } from "@/app/actions/exercise-history";
import { Confetti } from "./ui/Confetti";
import ChangeWorkoutModal from "./ChangeWorkoutModal";
import ExerciseSwapModal from "./ExerciseSwapModal";
import { useCoachMarks } from "@/hooks/useCoachMarks";
import { CoachMarkOverlay } from "./onboarding/CoachMarkOverlay";
import { FirstWorkoutSummary } from "./onboarding/FirstWorkoutSummary";
import {
	exerciseNameKey,
	findWorkoutExercise,
	getWorkoutExerciseAlternatives,
} from "@/lib/workout-exercises";

const DAYS = [
	"Sunday",
	"Monday",
	"Tuesday",
	"Wednesday",
	"Thursday",
	"Friday",
	"Saturday",
];

// In-progress workout draft persisted to localStorage (keyed by session date)
// so swaps, skips, and marked sets survive a refresh/close. Cleared once the
// full workout is completed and saved.
type WorkoutDraft = {
	v: 1;
	exercises: Exercise[];
	bodyWeight: number;
	step: number;
	activeExerciseIndex: number | null;
	activeMode: WorkoutMode;
	hasChangedWorkout: boolean;
	updatedAt: number;
};

function draftKey(sessionDate: string) {
	return `workout-draft:${sessionDate}`;
}

function loadDraft(sessionDate: string): WorkoutDraft | null {
	if (typeof window === "undefined") return null;
	try {
		const raw = window.localStorage.getItem(draftKey(sessionDate));
		if (!raw) return null;
		const parsed = JSON.parse(raw) as WorkoutDraft;
		if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.exercises))
			return null;
		return parsed;
	} catch {
		return null;
	}
}

function saveDraft(sessionDate: string, draft: WorkoutDraft) {
	if (typeof window === "undefined") return;
	try {
		window.localStorage.setItem(draftKey(sessionDate), JSON.stringify(draft));
	} catch {
		// storage unavailable/full — ignore, in-memory session still works
	}
}

function plateauPromptKey(sessionDate: string, exerciseKey: string) {
	return `plateau-prompted:${sessionDate}:${exerciseKey}`;
}

function wasPlateauPrompted(sessionDate: string, exerciseKey: string) {
	if (typeof window === "undefined") return false;
	try {
		return (
			window.sessionStorage.getItem(
				plateauPromptKey(sessionDate, exerciseKey),
			) === "1"
		);
	} catch {
		return false;
	}
}

function markPlateauPrompted(sessionDate: string, exerciseKey: string) {
	if (typeof window === "undefined") return;
	try {
		window.sessionStorage.setItem(
			plateauPromptKey(sessionDate, exerciseKey),
			"1",
		);
	} catch {
		// Best-effort only; the in-memory ref still prevents repeat prompts.
	}
}

function clearDraft(sessionDate: string) {
	if (typeof window === "undefined") return;
	try {
		window.localStorage.removeItem(draftKey(sessionDate));
	} catch {
		// ignore
	}
}

interface WorkoutSessionProps {
	template: WorkoutTemplate | null;
	initialBodyWeight?: number | null;
	initialWorkoutLog?: WorkoutLog | null;
	initialPRs?: Record<string, { weight: number; reps: number }>;
	lastSessionSets?: Record<string, LastExerciseSets[]>;
	date?: string;
	mode?: WorkoutMode;
	userDefaultRest?: number;
	logWeightBeforeWorkout?: boolean;
	allExercises?: ExerciseDefinition[];
	customExerciseNames?: string[] | null;
	isMerged?: boolean;
	tour?: boolean;
}

export default function WorkoutSession({
	template,
	initialBodyWeight,
	initialWorkoutLog,
	initialPRs = {},
	lastSessionSets = {},
	date,
	mode = "LIVE_SESSION",
	userDefaultRest = 90,
	logWeightBeforeWorkout = true,
	allExercises = [],
	customExerciseNames = null,
	isMerged = false,
	tour = false,
}: WorkoutSessionProps) {
	// Sync logic for initial weight and step
	const effectiveBodyWeight =
		initialWorkoutLog?.bodyWeight || initialBodyWeight || 0;

	const stepAfterStart = () =>
		!logWeightBeforeWorkout || effectiveBodyWeight > 0 ? 2 : 1;

	const [activeMode, setActiveMode] = useState<WorkoutMode>(mode);
	const [showFirstWorkoutSummary, setShowFirstWorkoutSummary] = useState(false);
	const coachMarks = useCoachMarks(tour && activeMode === "LIVE_SESSION");
	const [step, setStep] = useState(mode === "MANUAL_LOG" && initialWorkoutLog?.exercises?.length ? 2 : 0);
	const [activeExerciseIndex, setActiveExerciseIndex] = useState<number | null>(
		null,
	);
	const firstWeightInput = useRef<HTMLInputElement>(null);

	function getPrefilledSets(
		ex: {
			exerciseId?: string;
			name: string;
			targetSets?: number;
			targetReps?: number;
			lastWeight?: number;
		},
		modeForSets: WorkoutMode = activeMode,
		history = lastSessionSets,
	) {
		const exKey = ex.exerciseId;
		const exNameKey = ex.name?.toLowerCase().trim();
		const pastSets =
			(exKey && history[exKey]) ||
			(exNameKey && history[exNameKey]) ||
			(ex.name && history[ex.name]);

		if (pastSets && pastSets.length > 0) {
			if (modeForSets === "MANUAL_LOG") {
				return pastSets.map((set) => ({ ...set, completed: true }));
			}
			const totalCount = Math.max(ex.targetSets || 1, pastSets.length);
			return Array.from({ length: totalCount }).map((_, idx) => {
				const pastSet = pastSets[idx] || pastSets[pastSets.length - 1];
				return {
					weight: pastSet.weight || 0,
					reps: pastSet.reps || ex.targetReps || 0,
					completed: false,
				};
			});
		}

		return Array.from({ length: ex.targetSets || 1 }).map(() => ({
			weight: ex.lastWeight || 0,
			reps: ex.targetReps || 0,
			completed: modeForSets === "MANUAL_LOG",
		}));
	}

	function buildCustomWorkoutExercise(name: string, index: number, history = lastSessionSets): Exercise {
		const definition = findWorkoutExercise(allExercises, name);
		const exerciseId = definition?.id || `custom-${index}-${Date.now()}`;
		const sets = getPrefilledSets({ exerciseId, name, targetSets: 3, targetReps: 10 }, activeMode, history);
		const pr = initialPRs[exerciseId] ?? initialPRs[name];
		return {
			exerciseId,
			name,
			targetSets: sets.length,
			targetReps: sets[0]?.reps || 10,
			lastWeight: sets[0]?.weight || 0,
			pr: pr?.weight || 0,
			prReps: pr?.reps || 0,
			restDuration: 90,
			unit: definition?.unit || "reps",
			isDone: false,
			sets,
		};
	}

	const [exercises, setExercises] = useState<Exercise[]>(() => {
		const loggedExs = initialWorkoutLog?.exercises;
		const hasLog = Array.isArray(loggedExs) && loggedExs.length > 0;

		// Log-first: when a log already exists for the day, rebuild the session
		// from what was ACTUALLY performed (swaps, custom exercises, completed /
		// skipped sets) instead of the planned template. Only append planned
		// exercises that were never logged as pending while the workout is still
		// IN PROGRESS — a completed log already represents the final session, so
		// re-adding planned exercises would resurrect swapped-away or skipped
		// ones as pending duplicates.
		if (hasLog) {
			const built: Exercise[] = loggedExs.map((le) => {
				const tpl = template?.exercises?.find(
					(t) =>
						t.exerciseId === le.exerciseId ||
						t.name.toLowerCase() === (le.name || "").toLowerCase(),
				);
				return {
					...(tpl ? { ...tpl } : {}),
					exerciseId: le.exerciseId || tpl?.exerciseId || "",
					name: le.name,
					targetSets: tpl?.targetSets ?? (le.sets?.length || 3),
					targetReps: tpl?.targetReps ?? (Number(le.sets?.[0]?.reps) || 10),
					lastWeight: 0,
					pr:
						initialPRs[le.exerciseId]?.weight ||
						initialPRs[le.name]?.weight ||
						0,
					prReps:
						initialPRs[le.exerciseId]?.reps || initialPRs[le.name]?.reps || 0,
					restDuration: tpl?.restDuration ?? 90,
					unit: "reps",
					isDone: true,
					isSkipped: !!le.isSkipped,
					sets: (le.sets || []).map((set) => ({
						weight: Number(set.weight) || 0,
						reps: Number(set.reps) || 0,
						completed: set.completed ?? (mode === "MANUAL_LOG" && !le.isSkipped),
					})),
				} as Exercise;
			});

			if (!initialWorkoutLog?.completedAt) {
				const pending = customExerciseNames?.length
					? customExerciseNames.map((name, index) =>
							template?.exercises.find((ex) => exerciseNameKey(ex.name) === exerciseNameKey(name)) ??
							buildCustomWorkoutExercise(name, index))
					: template?.exercises || [];
				for (const t of pending) {
					const alreadyThere = built.some(
						(b) =>
							b.exerciseId === t.exerciseId ||
							b.name.toLowerCase() === t.name.toLowerCase(),
					);
					if (alreadyThere) continue;
					built.push({
						...t,
						sets: getPrefilledSets(t, activeMode),
						pr:
							initialPRs[t.exerciseId]?.weight ||
							initialPRs[t.name]?.weight ||
							0,
						prReps:
							initialPRs[t.exerciseId]?.reps || initialPRs[t.name]?.reps || 0,
						isDone: false,
					});
				}
			}
			return built;
		}

		if (customExerciseNames && customExerciseNames.length > 0) {
			return customExerciseNames.map((name, index) => buildCustomWorkoutExercise(name, index));
		}
		if (template?.exercises) {
			return template.exercises.map((ex) => {
				const loggedEx = initialWorkoutLog?.exercises?.find(
					(le: any) =>
						(ex.exerciseId && le.exerciseId === ex.exerciseId) ||
						(le.name &&
							ex.name &&
							le.name.toLowerCase() === ex.name.toLowerCase()),
				);
				const initialSets = loggedEx
					? loggedEx.sets
					: getPrefilledSets(ex, activeMode);
				return {
					...ex,
					sets: initialSets,
					pr:
						initialPRs[ex.exerciseId]?.weight ||
						initialPRs[ex.name]?.weight ||
						0,
					prReps:
						initialPRs[ex.exerciseId]?.reps || initialPRs[ex.name]?.reps || 0,
					isDone: !!loggedEx,
				};
			});
		}
		return [];
	});
	const [bodyWeight, setBodyWeight] = useState<number>(effectiveBodyWeight);
	const [updateTemplate, setUpdateTemplate] = useState(false);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [isSubmittingWeight, setIsSubmittingWeight] = useState(false);
	const [isSubmittingExercise, setIsSubmittingExercise] = useState(false);
	const [showSuccess, setShowSuccess] = useState(false);
	const [showCelebration, setShowCelebration] = useState(false);
	const [savedLogId, setSavedLogId] = useState<string | null>(null);
	const [plateauDetected, setPlateauDetected] = useState(false);
	const [plateauSessions, setPlateauSessions] = useState<
		ExerciseHistorySession[]
	>([]);
	const [plateauModalIndex, setPlateauModalIndex] = useState<number | null>(
		null,
	);
	const plateauPrompted = useRef<Set<string>>(new Set());
	const plateauForExercise = useRef<string | null>(null);
	const activeExerciseKeyRef = useRef<string | null>(null);
	const [triggerConfetti, setTriggerConfetti] = useState(false);
	const [showChangeWorkout, setShowChangeWorkout] = useState(false);
	const [showCompleteConfirm, setShowCompleteConfirm] = useState(false);
	const [swapIndex, setSwapIndex] = useState<number | null>(null);
	const [hasChangedWorkout, setHasChangedWorkout] = useState(
		!!(customExerciseNames && customExerciseNames.length > 0),
	);
	const [showMobilityWarmup, setShowMobilityWarmup] = useState(false);
	const [warmupIndex, setWarmupIndex] = useState(0);
	const [warmupDone, setWarmupDone] = useState<Set<string>>(new Set());

	const warmupMovements = useMemo(
		() =>
			resolveMovements(
				(template as any)?.mobilityWarmupIds,
				(template as any)?.customMobilityWarmups,
			),
		[template],
	);
	const isLastWarmup = warmupIndex === warmupMovements.length - 1;

	const splitName =
		initialWorkoutLog?.splitName || template?.splitName || (hasChangedWorkout ? "Custom Workout" : "Workout");
	const dayOfWeek = template?.dayOfWeek ?? new Date().getDay();
	const weekNumber = template?.weekNumber || 1;

	// Server falls back to UTC dates; use the client's local date for live sessions
	// so workouts completed after midnight (IST) aren't stamped as yesterday.
	const effectiveDate = useMemo(() => {
		return date ?? format(new Date(), "yyyy-MM-dd");
	}, [date]);

	// True when this session was opened from an already-completed log and
	// nothing has been edited — used to make re-completing a no-op instead of
	// re-writing (and possibly polluting) the saved workout.
	const sessionUnchanged = useMemo(() => {
		const log = initialWorkoutLog;
		if (!log?.completedAt) return false;
		const saved = log.exercises || [];
		if (exercises.length === 0 || exercises.length !== saved.length)
			return false;
		for (let i = 0; i < exercises.length; i++) {
			const cur = exercises[i];
			const prev = saved[i];
			if (!prev) return false;
			if (cur.name !== prev.name || cur.exerciseId !== prev.exerciseId)
				return false;
			if (!!cur.isSkipped !== !!prev.isSkipped) return false;
			const fmt = (s: Array<{ weight: number; reps: number }>) =>
				s.map((x) => `${x.weight}|${x.reps}`).join(",");
			if (fmt(cur.sets) !== fmt(prev.sets || [])) return false;
		}
		return true;
	}, [exercises, initialWorkoutLog]);

	const sessionStats = useSessionStats(
		exercises,
		initialWorkoutLog?.id || "",
		"", // userId handled serverside
		splitName || "Workout",
		splitName,
		effectiveDate,
		userDefaultRest,
		initialWorkoutLog?.startedAt,
	);

	const timer = useRestTimer();

	const activeExerciseKey = useMemo(() => {
		if (activeExerciseIndex === null) return null;
		const exercise = exercises[activeExerciseIndex];
		if (!exercise) return null;
		return exercise.exerciseId || exercise.name;
	}, [activeExerciseIndex, exercises]);

	activeExerciseKeyRef.current = activeExerciseKey;

	const handlePlateauDetected = useCallback(
		(detected: boolean, sessions: ExerciseHistorySession[]) => {
			// Ignore a late response from the previous exercise's history card.
			if (activeExerciseKeyRef.current !== activeExerciseKey) return;

			setPlateauDetected(detected);
			if (detected) {
				plateauForExercise.current = activeExerciseKey;
				setPlateauSessions(sessions);
			} else if (plateauForExercise.current === activeExerciseKey) {
				plateauForExercise.current = null;
				setPlateauSessions([]);
			}
		},
		[activeExerciseKey],
	);

	useEffect(() => {
		setPlateauDetected(false);
		setPlateauSessions([]);
		setPlateauModalIndex(null);
		plateauForExercise.current = null;
	}, [activeExerciseIndex]);

	useEffect(() => {
		if (!plateauDetected || !activeExerciseKey) return;
		if (plateauForExercise.current !== activeExerciseKey) return;
		if (activeMode !== "LIVE_SESSION") return;
		if (activeExerciseIndex === null) return;

		const exercise = exercises[activeExerciseIndex];
		if (!exercise || exercise.isDone) return;
		if (!exercise.sets.some((set) => !set.completed)) return;
		if (plateauPrompted.current.has(activeExerciseKey)) return;
		if (wasPlateauPrompted(effectiveDate, activeExerciseKey)) return;

		plateauPrompted.current.add(activeExerciseKey);
		markPlateauPrompted(effectiveDate, activeExerciseKey);
		setPlateauModalIndex(activeExerciseIndex);
	}, [
		plateauDetected,
		activeExerciseKey,
		activeMode,
		activeExerciseIndex,
		exercises,
		effectiveDate,
	]);

	useEffect(() => {
		if (step > 0 && template && exercises.length > 0) {
			document.body.classList.add("hide-mobile-nav");
		} else {
			document.body.classList.remove("hide-mobile-nav");
		}
		return () => document.body.classList.remove("hide-mobile-nav");
	}, [step, template, exercises.length]);

	// Restore an in-progress draft (swaps, skips, marked sets) once on mount.
	// For merged sessions, always start fresh — the merged template is the source of truth
	// and a stale draft from a previous unrelated session must never overwrite it.
	const draftRestored = useRef(false);
	useEffect(() => {
		if (draftRestored.current) return;
		draftRestored.current = true;
		if (isMerged) return; // merged sessions never resume from draft
		const draft = loadDraft(effectiveDate);
		if (!draft || draft.exercises.length === 0) return;
		const savedAt = initialWorkoutLog?.updatedAt ?? initialWorkoutLog?.completedAt ?? initialWorkoutLog?.createdAt;
		if (savedAt && draft.updatedAt <= new Date(savedAt).getTime()) return;
		setExercises(draft.exercises);
		if (typeof draft.step === "number") {
			setStep(draft.step === 1 && !logWeightBeforeWorkout ? 2 : draft.step);
		}
		if (
			draft.activeExerciseIndex !== null &&
			draft.activeExerciseIndex !== undefined &&
			draft.exercises[draft.activeExerciseIndex]
		) {
			setActiveExerciseIndex(draft.activeExerciseIndex);
		}
		if (typeof draft.bodyWeight === "number") setBodyWeight(draft.bodyWeight);
		if (typeof draft.hasChangedWorkout === "boolean") {
			setHasChangedWorkout(draft.hasChangedWorkout);
		}
		if (draft.activeMode && mode !== "MANUAL_LOG") setActiveMode(draft.activeMode);
	}, [effectiveDate, initialWorkoutLog, isMerged, logWeightBeforeWorkout, mode]);

	// Persist the current session state whenever it changes.
	useEffect(() => {
		if (exercises.length === 0) return;
		// Don't draft an already-completed, unedited session.
		if (sessionUnchanged) return;
		saveDraft(effectiveDate, {
			v: 1,
			exercises,
			bodyWeight,
			step,
			activeExerciseIndex,
			activeMode,
			hasChangedWorkout,
			updatedAt: Date.now(),
		});
	}, [
		exercises,
		bodyWeight,
		step,
		activeExerciseIndex,
		activeMode,
		hasChangedWorkout,
		sessionUnchanged,
		effectiveDate,
	]);

	const addSet = (exerciseIndex: number) => {
		setExercises((prev) => {
			const newExs = [...prev];
			const targetEx = { ...newExs[exerciseIndex] };

			let newSet = {
				weight: targetEx.lastWeight || 0,
				reps: targetEx.targetReps || 0,
				completed: activeMode === "MANUAL_LOG",
			};

			if (targetEx.sets.length > 0) {
				const lastSet = targetEx.sets[targetEx.sets.length - 1];
				newSet = { ...lastSet, completed: activeMode === "MANUAL_LOG" };
			}

			targetEx.sets = [...targetEx.sets, newSet];
			newExs[exerciseIndex] = targetEx;
			return newExs;
		});
	};

	const removeSet = (exerciseIndex: number, setIndex: number) => {
		setExercises((prev) => {
			const newExs = [...prev];
			const targetEx = { ...newExs[exerciseIndex] };
			if (targetEx.sets.length > 1) {
				const newSets = [...targetEx.sets];
				newSets.splice(setIndex, 1);
				targetEx.sets = newSets;
				newExs[exerciseIndex] = targetEx;
			}
			return newExs;
		});
	};

	const updateSet = (
		exerciseIndex: number,
		setIndex: number,
		field: "weight" | "reps" | "completed",
		value: number | boolean,
	) => {
		setExercises((prev) => {
			const newExs = [...prev];
			const targetEx = { ...newExs[exerciseIndex] };
			const newSets = [...targetEx.sets];
			const oldVal = newSets[setIndex][field as keyof (typeof newSets)[0]];
			newSets[setIndex] = { ...newSets[setIndex], [field]: value } as any;
			targetEx.sets = newSets;
			newExs[exerciseIndex] = targetEx;

			if (field === "completed" && value === true && oldVal !== true) {
				const rest = targetEx.restDuration || userDefaultRest;
				if (rest > 0 && activeMode === "LIVE_SESSION") {
					timer.start(rest);
				}
			}

			return newExs;
		});
	};

	const applyPlateauProgression = (
		exerciseIndex: number,
		progression: PlateauProgression,
		lastSession?: ExerciseHistorySession | null,
	) => {
		setExercises((prev) => {
			const newExs = [...prev];
			const target = { ...newExs[exerciseIndex] };
			const session =
				lastSession && lastSession.sets.length > 0 ? lastSession : null;

			if (session) {
				const baselineSets = session.sets;
				const buildSet = (base: { weight: number; reps: number }) => ({
					weight: base.weight,
					reps: progression === "reps" ? base.reps + 1 : base.reps,
					completed: false,
				});
				const allSetsIncomplete = target.sets.every((set) => !set.completed);

				target.lastWeight = session.topSetWeight || target.lastWeight || 0;

				if (allSetsIncomplete) {
					let nextSets = baselineSets.map(buildSet);
					if (progression === "sets") {
						nextSets = [
							...nextSets,
							buildSet(baselineSets[baselineSets.length - 1]),
						];
					}
					target.sets = nextSets;
					target.targetSets = nextSets.length;
				} else {
					let nextSets = target.sets.map((set, index) => {
						if (set.completed) return set;
						const base =
							baselineSets[index] ?? baselineSets[baselineSets.length - 1];
						return { ...set, ...buildSet(base) };
					});
					if (progression === "sets") {
						nextSets = [
							...nextSets,
							buildSet(baselineSets[baselineSets.length - 1]),
						];
					}
					target.sets = nextSets;
					target.targetSets = Math.max(target.targetSets || 0, nextSets.length);
				}

				// Use the most common rep count (tie-break toward the higher
				// reps) so the target reflects the working sets rather than
				// only the heavier top set.
				const repsCounts = new Map<number, number>();
				for (const set of baselineSets) {
					repsCounts.set(set.reps, (repsCounts.get(set.reps) || 0) + 1);
				}
				let targetReps = baselineSets[0].reps;
				let mostCommonCount = 0;
				for (const [reps, count] of repsCounts) {
					if (
						count > mostCommonCount ||
						(count === mostCommonCount && reps > targetReps)
					) {
						targetReps = reps;
						mostCommonCount = count;
					}
				}
				target.targetReps =
					progression === "reps" ? targetReps + 1 : targetReps;
			} else if (progression === "reps") {
				const currentReps =
					target.sets.find((set) => !set.completed)?.reps ||
					target.targetReps ||
					0;
				const nextReps = currentReps + 1;

				target.targetReps = nextReps;
				target.sets = target.sets.map((set) =>
					set.completed ? set : { ...set, reps: (set.reps || currentReps) + 1 },
				);
			} else if (progression === "sets") {
				const lastSet = target.sets[target.sets.length - 1];
				const nextSet = lastSet
					? {
							...lastSet,
							reps: lastSet.reps || target.targetReps || 0,
							completed: false,
						}
					: {
							weight: target.lastWeight || 0,
							reps: target.targetReps || 0,
							completed: false,
						};

				target.sets = [...target.sets, nextSet];
				target.targetSets = Math.max(
					target.targetSets || 0,
					target.sets.length,
				);
			}

			newExs[exerciseIndex] = target;
			return newExs;
		});

		setPlateauModalIndex(null);
	};

	const moveExercise = (idx: number, direction: "up" | "down") => {
		const targetIdx = direction === "up" ? idx - 1 : idx + 1;
		if (targetIdx < 0 || targetIdx >= exercises.length) return;
		setExercises((prev) => {
			const next = [...prev];
			[next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
			return next;
		});
	};

	const workoutNames = useMemo(() => exercises.map((exercise) => exercise.name), [exercises]);
	const swapAlternatives = useMemo(
		() => exercises.map((exercise) => getWorkoutExerciseAlternatives(exercise, workoutNames, allExercises)),
		[allExercises, exercises, workoutNames],
	);
	const canSwap = (exercise: Exercise, index: number) =>
		swapAlternatives[index].length > 0 && !exercise.isDone && !exercise.isSkipped &&
		(activeMode !== "LIVE_SESSION" || !exercise.sets.some((set) => set.completed));

	const handleSwapExercise = (index: number, newName: string) => {
		const definition = findWorkoutExercise(allExercises, newName);
		if (!definition) return;
		const pr = initialPRs[definition.id || ""] ?? initialPRs[definition.name];
		const newKey = exerciseNameKey(definition.name);
		setExercises((prev) => {
			const current = prev[index];
			if (!current || !canSwap(current, index) || prev.some((exercise) => exerciseNameKey(exercise.name) === newKey)) return prev;
			const target: Exercise = {
				exerciseId: definition.id || definition.name,
				name: definition.name,
				targetSets: current.targetSets,
				targetReps: current.targetReps,
				unit: definition.unit || "reps",
				restDuration: current.restDuration,
				alternatives: current.alternatives,
				pr: pr?.weight || 0,
				prReps: pr?.reps || 0,
				sets: [],
			};
			target.sets = getPrefilledSets(target, activeMode);
			target.lastWeight = target.sets[0]?.weight || 0;
			return prev.map((exercise, idx) => idx === index ? target : exercise);
		});
		setSwapIndex(null);
	};

	const swapExercise = swapIndex === null ? undefined : exercises[swapIndex];
	const swapModal = swapIndex !== null && swapExercise && canSwap(swapExercise, swapIndex) && (
		<ExerciseSwapModal
			key={`${swapIndex}-${swapExercise.name}`}
			currentName={swapExercise.name}
			alternatives={swapAlternatives[swapIndex]}
			onClose={() => setSwapIndex(null)}
			onSwap={(name) => handleSwapExercise(swapIndex, name)}
		/>
	);

	const plateauSession = plateauSessions[0] ?? null;
	const plateauModal =
		plateauModalIndex !== null && exercises[plateauModalIndex] ? (
			<PlateauModal
				key={`${exercises[plateauModalIndex].exerciseId || exercises[plateauModalIndex].name}-plateau`}
				exercise={exercises[plateauModalIndex]}
				lastSession={plateauSession}
				onClose={() => setPlateauModalIndex(null)}
				onApply={(progression) => {
					if (plateauModalIndex === null) return;
					applyPlateauProgression(
						plateauModalIndex,
						progression,
						plateauSession,
					);
				}}
			/>
		) : null;

	const handleSubmit = async () => {
		const unfinishedExercises = exercises.filter((ex) => !(ex as any).isDone);
		if (unfinishedExercises.length > 0) {
			setShowCompleteConfirm(true);
			return;
		}
		// Already completed and nothing changed — completing again is a no-op so
		// the saved workout (swaps, sets) is never rewritten or lost.
		if (sessionUnchanged) {
			setSavedLogId(initialWorkoutLog?.id || null);
			clearDraft(effectiveDate);
			setShowSuccess(true);
			setShowCelebration(true);
			return;
		}
		await doSaveWorkout();
	};

	const doSaveWorkout = async () => {
		setIsSubmitting(true);
		setShowCompleteConfirm(false);
		try {
			const savedLog = await saveWorkoutSession(
				{
					bodyWeight: bodyWeight && bodyWeight > 0 ? bodyWeight : undefined,
					exercises: exercises.map((ex) => ({
						exerciseId: ex.exerciseId,
						name: ex.name,
						sets: ex.sets.map((s) => ({ weight: s.weight, reps: s.reps })),
						isDone: (ex as any).isDone,
						isSkipped: ex.isSkipped,
					})),
					splitName,
					name: splitName || "Workout Session",
					startedAt: sessionStats.stats.startedAt || undefined,
				},
				updateTemplate && !isMerged,
				effectiveDate,
			);
			setSavedLogId(savedLog.id);
			// Workout is complete — stop treating the current state as a draft.
			clearDraft(effectiveDate);
			setShowSuccess(true);
			setShowCelebration(true);
		} catch (error) {
			console.error(error);
			alert("Failed to save workout.");
		} finally {
			setIsSubmitting(false);
		}
	};

	const handleBodyWeightSubmit = async () => {
		if (!bodyWeight || bodyWeight <= 0) return;
		setIsSubmittingWeight(true);
		try {
			await saveBodyWeight(bodyWeight, effectiveDate);
			setStep(2);
		} catch (error) {
			console.error(error);
			alert("Failed to save body weight.");
		} finally {
			setIsSubmittingWeight(false);
		}
	};

	const handleSingleExerciseSubmit = async () => {
		if (activeExerciseIndex === null) return;
		setIsSubmittingExercise(true);
		try {
			let hasNewPR = false;
			const exercise = exercises[activeExerciseIndex];
			await saveSingleExerciseLog(exercise, updateTemplate, effectiveDate);

			const maxWeightThisSession = Math.max(
				...exercise.sets.map((s) => s.weight || 0),
			);
			const maxRepsAtMaxWeight = Math.max(
				...exercise.sets
					.filter((s) => (s.weight || 0) === maxWeightThisSession)
					.map((s) => s.reps || 0),
			);

			// PR Detection - Only if NOT skipped
			if (!exercise.isSkipped) {
				const currentPR = exercise.pr ?? 0;
				const hasBaseline = currentPR > 0;
				const isWeightPR = hasBaseline && maxWeightThisSession > currentPR;
				const isRepPR =
					hasBaseline &&
					maxWeightThisSession === currentPR &&
					maxRepsAtMaxWeight > (exercise.prReps || 0);

				if (isWeightPR || isRepPR) {
					sessionStats.registerPR({
						exerciseName: exercise.name,
						newPRWeight: maxWeightThisSession,
						newPRReps: maxRepsAtMaxWeight,
						previousPRWeight: currentPR > 0 ? currentPR : null,
						previousPRReps: exercise.prReps || null,
						timestamp: new Date(),
					});

					// Mark locally that we hit a PR to show the badge
					hasNewPR = true;
					setTriggerConfetti(true);
					setTimeout(() => setTriggerConfetti(false), 500);
				}
			}

			// Mark as done locally
			setExercises((prev) => {
				const newExs = [...prev];
				newExs[activeExerciseIndex] = {
					...newExs[activeExerciseIndex],
					isDone: true,
					isNew: true, // Mark as completed in current session
					...(hasNewPR
						? {
								pr: maxWeightThisSession,
								prReps: maxRepsAtMaxWeight,
								isNewPR: true,
							}
						: {}),
				} as any;
				return newExs;
			});

			setStep(2);
			setActiveExerciseIndex(null);
		} catch (error) {
			console.error(error);
			alert("Failed to save exercise.");
		} finally {
			setIsSubmittingExercise(false);
		}
	};

	function restorePlannedWorkout() {
		const restored = (template?.exercises ?? []).map((exercise) => {
			const logged = initialWorkoutLog?.exercises?.find(
				(entry) => (exercise.exerciseId && entry.exerciseId === exercise.exerciseId) ||
					(entry.name && exerciseNameKey(entry.name) === exerciseNameKey(exercise.name)),
			);
			const pr = initialPRs[exercise.exerciseId] ?? initialPRs[exercise.name];
			return {
				...exercise,
				sets: logged?.sets ?? getPrefilledSets(exercise, activeMode),
				pr: pr?.weight || 0,
				prReps: pr?.reps || 0,
				isDone: !!logged,
				isSkipped: !!logged?.isSkipped,
			};
		});
		clearDraft(effectiveDate);
		setExercises(restored);
		setHasChangedWorkout(false);
	}

	const handleChangeWorkout = async (selectedNames: string[]) => {
		if (selectedNames.length === 0) {
			await deleteCustomWorkoutPlan(effectiveDate);
			restorePlannedWorkout();
			return;
		}

		const existingNames = new Set(exercises.map((exercise) => exerciseNameKey(exercise.name)));
		const added = selectedNames
			.filter((name) => !existingNames.has(exerciseNameKey(name)))
			.map((name) => ({ name, exerciseId: findWorkoutExercise(allExercises, name)?.id }));
		const history = {
			...lastSessionSets,
			...(added.length > 0 ? await getLastExerciseSetsBulk(added, effectiveDate) : {}),
		};
		await saveCustomWorkoutPlan(selectedNames, effectiveDate);
		const remaining = [...exercises];
		setExercises(selectedNames.map((name, index) => {
			const key = exerciseNameKey(name);
			const existing = remaining.findIndex((exercise) => exerciseNameKey(exercise.name) === key);
			return existing >= 0 ? remaining.splice(existing, 1)[0] : buildCustomWorkoutExercise(name, index, history);
		}));
		setHasChangedWorkout(true);
	};

	const changeWorkoutModal = showChangeWorkout && (
		<ChangeWorkoutModal
			exercises={allExercises}
			preSelectedExerciseNames={workoutNames}
			hasPlannedWorkout={!!template}
			onClose={() => setShowChangeWorkout(false)}
			onConfirm={handleChangeWorkout}
		/>
	);

	const handleRemoveCustomWorkout = async () => {
		try {
			await deleteCustomWorkoutPlan(effectiveDate);
			restorePlannedWorkout();
		} catch (error) {
			console.error("Failed to remove custom workout:", error);
			alert("Failed to remove custom workout.");
		}
	};

	const handleWarmupNext = () => {
		const current = warmupMovements[warmupIndex];
		if (current) {
			setWarmupDone((prev) => new Set(prev).add(current.id));
		}
		if (isLastWarmup) {
			setShowMobilityWarmup(false);
			setStep(stepAfterStart());
		} else {
			setWarmupIndex((i) => Math.min(i + 1, warmupMovements.length - 1));
		}
	};

	const handleWarmupSkip = () => {
		setShowMobilityWarmup(false);
		setStep(stepAfterStart());
	};

	const handleSkipExercise = async (idx: number) => {
		setIsSubmittingExercise(true);
		try {
			const targetEx = { ...exercises[idx], isSkipped: true, isDone: true };
			await saveSingleExerciseLog(targetEx, false, effectiveDate);

			setExercises((prev) => {
				const newExs = [...prev];
				newExs[idx] = targetEx;
				return newExs;
			});
		} catch (error) {
			console.error(error);
			alert("Failed to skip exercise.");
		} finally {
			setIsSubmittingExercise(false);
		}
	};

	if (exercises.length === 0) {
		return (
			<PageWithSidebar>
				<GlassCard className="p-12 md:mt-12 flex flex-col items-center justify-center text-center space-y-6 border-brand-primary/10 bg-brand-primary/5 max-w-2xl mx-auto min-h-[50vh]">
					<div className="w-20 h-20 rounded-3xl bg-brand-primary/10 flex items-center justify-center">
						<Dumbbell className="w-10 h-10 text-brand-primary" />
					</div>
					<div className="space-y-2">
						<h2 className="text-2xl font-black text-foreground uppercase tracking-widest">
							Rest Day
						</h2>
						<p className="text-xs font-bold text-foreground/40 max-w-sm mx-auto leading-relaxed uppercase tracking-wider">
							No exercises are planned for today. Take some time to recover and
							prepare for your next session.
						</p>
					</div>
					<button
						onClick={() => setShowChangeWorkout(true)}
						className="px-8 py-4 bg-brand-primary text-black rounded-2xl font-black text-xs uppercase tracking-[0.2em] shadow-[0_10px_30px_rgba(249,115,22,0.3)] hover:scale-105 active:scale-95 transition-all inline-flex items-center">
						<Dumbbell className="w-4 h-4 mr-2" />
						Train Something Today
					</button>
					<Link
						href="/dashboard"
						className="px-8 py-4 bg-foreground/10 text-foreground/60 rounded-2xl font-black text-xs uppercase tracking-[0.2em] hover:scale-105 active:scale-95 transition-all mt-4 inline-flex items-center">
						Back to Dashboard
					</Link>
				</GlassCard>
				{changeWorkoutModal}
			</PageWithSidebar>
		);
	}

	const completedCount = exercises.filter((ex) => (ex as any).isDone).length;
	const totalCount = exercises.length;
	const progress = totalCount > 0 ? (completedCount / totalCount) * 100 : 0;

	if (showMobilityWarmup && activeMode === "LIVE_SESSION") {
		const warmupExercises = warmupMovements.map((m) => ({
			isDone: warmupDone.has(m.id),
		})) as Exercise[];
		const warmupFooter = (
			<div className="max-w-lg mx-auto flex gap-3 w-full">
				<button
					onClick={handleWarmupSkip}
					className="w-[40%] py-4 rounded-2xl border border-foreground/10 text-foreground/50 hover:text-foreground hover:border-foreground/20 active:scale-95 transition-all text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2">
					<SkipForward className="w-4 h-4" />
					Skip All
				</button>
				<button
					onClick={handleWarmupNext}
					className="w-[60%] py-4 rounded-2xl bg-brand-primary text-black font-black text-xs uppercase tracking-[0.2em] shadow-[0_10px_30px_rgba(249,115,22,0.3)] hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center">
					{isLastWarmup ? (
						<>
							<CheckCircle2 className="w-4 h-4 mr-2" /> Done
						</>
					) : (
						<>
							Next <ArrowRight className="w-4 h-4 ml-2" />
						</>
					)}
				</button>
			</div>
		);
		return (
			<PageWithSidebar>
				<SessionLayout
					title="Mobility Warmup"
					maxWidth="max-w-lg"
					onBack={() => {
						setShowMobilityWarmup(false);
						setStep(0);
					}}
					exercises={warmupExercises}
					completedCount={warmupDone.size}
					totalCount={warmupMovements.length}
					progress={
						warmupMovements.length > 0
							? (warmupDone.size / warmupMovements.length) * 100
							: 0
					}
					mode={activeMode}
					timer={null}
					footer={warmupFooter}>
					<MobilityWarmupPanel
						movements={warmupMovements}
						currentIndex={warmupIndex}
						completedMovements={warmupDone}
						onSelectMovement={(idx) => setWarmupIndex(idx)}
					/>
				</SessionLayout>
			</PageWithSidebar>
		);
	}

	if (step === 0) {
		const footer = (
			<GlassCard className="max-w-3xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 py-4 md:py-3 shadow-[0_-20px_40px_rgba(0,0,0,0.2)] border-foreground/10 backdrop-blur-xl">
				<div className="flex items-center space-x-3">
					<div
						onClick={() =>
							setActiveMode(
								activeMode === "LIVE_SESSION" ? "MANUAL_LOG" : "LIVE_SESSION",
							)
						}
						className={cn(
							"w-10 h-6 rounded-full relative cursor-pointer transition-colors duration-300",
							activeMode === "LIVE_SESSION"
								? "bg-brand-primary border border-brand-primary"
								: "bg-foreground/10 border border-foreground/10",
						)}>
						<div
							className={cn(
								"absolute top-[3px]  w-4 h-4 bg-white rounded-full transition-all duration-300",
								activeMode === "LIVE_SESSION"
									? "right-1"
									: "left-1 bg-brand-primary",
							)}
						/>
					</div>
					<div className="flex flex-col text-left">
						<span className="text-[10px] font-black text-foreground uppercase tracking-wider">
							Currently Working Out?
						</span>
						<span className="text-[8px] font-bold text-foreground/40 uppercase">
							{activeMode === "LIVE_SESSION"
								? "Live Session + Timer"
								: "Manual History Log"}
						</span>
					</div>
				</div>

				<button
					onClick={async () => {
						if (activeMode === "LIVE_SESSION") {
							await requestNotificationPermission();
							setShowMobilityWarmup(true);
							sessionStats.startSession();
						} else {
							setStep(stepAfterStart());
						}
					}}
					className="w-full md:w-auto px-10 py-4 rounded-2xl font-black text-xs uppercase tracking-[0.2em] transition-all flex items-center justify-center bg-brand-primary text-black hover:scale-105 active:scale-95 shadow-[0_20px_40px_rgba(249,115,22,0.3)]">
					Start Now <ArrowRight className="w-4 h-4 ml-2" />
				</button>
			</GlassCard>
		);

		return (
			<SessionLayout
				title="Ready for your workout?"
				subtitle={`${DAYS[dayOfWeek]} • ${splitName}`}
				footer={footer}
				exercises={exercises}
				completedCount={completedCount}
				totalCount={totalCount}
				progress={progress}
				date={effectiveDate}
				mode={activeMode}
				timer={activeMode === "LIVE_SESSION" ? timer : null}>
				<div className="max-w-4xl mx-auto space-y-6">
					<GlassCard className="p-6 border-brand-primary/10 bg-brand-primary/5">
						<div className="flex items-center justify-between">
							<div className="flex items-center space-x-3">
								<div className="w-10 h-10 rounded-xl bg-brand-primary/20 flex items-center justify-center">
									<Dumbbell className="w-5 h-5 text-brand-primary" />
								</div>
								<div>
									<h3 className="text-xs font-black text-foreground uppercase tracking-widest">
										Daily Target
									</h3>
									<p className="text-[10px] font-bold text-foreground/40 uppercase">
										{totalCount} Exercises to complete
									</p>
								</div>
							</div>
							<div className="text-right">
								<p className="text-sm font-black text-foreground">
									{bodyWeight || "—"}{" "}
									<span className="text-[10px] text-foreground/40 uppercase">
										KG
									</span>
								</p>
								<p className="text-[8px] font-bold text-foreground/40 uppercase tracking-tighter">
									Body Weight
								</p>
							</div>
						</div>
					</GlassCard>

					<div className="space-y-3">
						<div className="flex items-center space-x-2 ml-2 mb-2">
							<Play className="w-3 h-3 text-brand-primary" />
							<h3 className="text-[10px] font-black text-foreground uppercase tracking-widest">
								Overview
							</h3>
						</div>
						{exercises.map((ex, idx) => (
							<GlassCard
								key={idx}
								className="p-4 flex items-center justify-between group">
								<div className="flex flex-col gap-3 w-full">
									{(ex as any).isNewPR ? (
										<div className="flex w-fit items-center space-x-1.5 px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
											<Trophy className="w-3 h-3 text-emerald-500" />
											<span className="text-[8px] font-black text-emerald-500 uppercase">
												New Record: {ex.pr} KG
											</span>
										</div>
									) : ex.pr && ex.pr > 0 ? (
										<div className="flex w-fit items-center space-x-1.5 px-2 py-1 rounded-lg bg-brand-primary/5 border border-brand-primary/10">
											<Trophy className="w-3 h-3 text-brand-primary" />
											<span className="text-[8px] font-black text-brand-primary uppercase">
												{ex.pr} KG
											</span>
										</div>
									) : null}

									<div className="flex items-center space-x-4 justify-between">
										<div className="flex items-center space-x-4">
											<div className="w-8 h-8 rounded-lg bg-foreground/5 flex items-center justify-center text-md font-black text-foreground/40">
												{idx + 1}
											</div>
											<div>
												<h4 className="text-md font-black text-foreground">
													{ex.name}
												</h4>
												<p className="text-[10px] font-bold text-foreground/40 uppercase tracking-widest">
													{ex.targetSets} Sets • {ex.targetReps} Reps
												</p>
											</div>
										</div>
										<div className="flex items-center space-x-4">
											{canSwap(ex, idx) && (
												<button
													onClick={() => setSwapIndex(idx)}
													className="p-2 text-foreground/30 hover:text-brand-primary hover:bg-brand-primary/10 transition-colors rounded-lg"
													aria-label={`Swap ${ex.name}`}>
													<ArrowLeftRight className="w-4 h-4" />
												</button>
											)}
											<div className="text-right min-w-[60px]">
												<p className="text-md font-black text-foreground">
													{ex.lastWeight || "—"} KG
												</p>
												<p className="text-[8px] font-bold text-foreground/40 uppercase tracking-tighter">
													Last
												</p>
											</div>
										</div>
									</div>
								</div>
							</GlassCard>
						))}
					</div>

					<div className="flex gap-3">
						{!hasChangedWorkout && (
							<button
								onClick={() => setShowChangeWorkout(true)}
								className="flex-1 py-4 rounded-2xl border border-dashed border-foreground/20 text-foreground/40 hover:text-foreground hover:border-brand-primary hover:bg-brand-primary/5 transition-all text-[10px] font-black uppercase tracking-widest flex items-center justify-center">
								<Dumbbell className="w-4 h-4 mr-2" />
								Change Today's Workout
							</button>
						)}
						{hasChangedWorkout && (
							<>
								<button
									onClick={() => setShowChangeWorkout(true)}
									className="flex-1 py-4 rounded-2xl border border-dashed border-foreground/20 text-foreground/40 hover:text-foreground hover:border-brand-primary hover:bg-brand-primary/5 transition-all text-[10px] font-black uppercase tracking-widest flex items-center justify-center">
									<RefreshCw className="w-4 h-4 mr-2" />
									Change Exercises
								</button>
								<button
									onClick={handleRemoveCustomWorkout}
									className="flex-1 py-4 rounded-2xl border border-dashed border-rose-500/20 text-rose-400/60 hover:text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/5 transition-all text-[10px] font-black uppercase tracking-widest flex items-center justify-center">
									<XCircle className="w-4 h-4 mr-2" />
									Remove Custom
								</button>
							</>
						)}
					</div>
				</div>

				{changeWorkoutModal}
				{swapModal}
			</SessionLayout>
		);
	}

	if (step === 1) {
		const footer = (
			<button
				onClick={handleBodyWeightSubmit}
				disabled={!bodyWeight || bodyWeight <= 0 || isSubmittingWeight}
				className="max-w-3xl mx-auto w-[calc(100%-3rem)] md:w-full px-10 py-5 rounded-2xl font-black text-xs uppercase tracking-[0.2em] transition-all flex items-center justify-center bg-brand-primary text-black hover:scale-105 active:scale-95 shadow-[0_20px_40px_rgba(249,115,22,0.3)] backdrop-blur-xl">
				{isSubmittingWeight ? (
					<Loader2 className="w-5 h-5 animate-spin" />
				) : (
					<>
						Continue <ArrowRight className="w-5 h-5 ml-2" />
					</>
				)}
			</button>
		);

		return (
			<PageWithSidebar>
				<SessionLayout
					title="Step 1: Body Weight"
					maxWidth="max-w-md"
					exercises={exercises}
					completedCount={completedCount}
					totalCount={totalCount}
					progress={progress}
					date={effectiveDate}
					mode={activeMode}
					timer={activeMode === "LIVE_SESSION" ? timer : null}
					footer={footer}
					stats={sessionStats.stats}>
					<GlassCard className="p-8 space-y-8 flex flex-col items-center justify-center min-h-[40vh]">
						<div className="text-center space-y-2">
							<h2 className="text-2xl font-black text-foreground uppercase tracking-wider">
								Current Weight
							</h2>
							<p className="text-xs font-bold text-foreground/40 uppercase tracking-widest">
								Log today's body weight
							</p>
						</div>

						<div className="flex items-end justify-center space-x-2">
							<input
								type="number"
								value={bodyWeight || ""}
								placeholder="0.0"
								onChange={(e) => setBodyWeight(Number(e.target.value))}
								className="w-32 bg-transparent text-5xl text-center font-black text-brand-primary outline-none border-b-2 border-foreground/10 focus:border-brand-primary transition-colors pb-2"
								autoFocus
							/>
							<span className="text-xl font-black text-foreground/20 uppercase mb-2">
								KG
							</span>
						</div>
					</GlassCard>
				</SessionLayout>
			</PageWithSidebar>
		);
	}

	if (step === 2) {
		const footer = (
			<GlassCard className="max-w-3xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 py-4 md:py-3 shadow-[0_-20px_40px_rgba(0,0,0,0.2)] border-foreground/10 backdrop-blur-xl">
				<div className="flex items-center space-x-3">
					<div
						onClick={() => setUpdateTemplate(!updateTemplate)}
						className={cn(
							"w-10 h-6 rounded-full relative cursor-pointer transition-colors duration-300",
							updateTemplate
								? "bg-brand-primary border border-brand-primary"
								: "bg-foreground/10 border border-foreground/10",
						)}>
						<div
							className={cn(
								"absolute top-[3px]  w-4 h-4 bg-white rounded-full transition-all duration-300",
								updateTemplate ? "right-1" : "left-1 bg-brand-primary",
							)}
						/>
					</div>
					<div className="flex flex-col text-left">
						<span className="text-[10px] font-black text-foreground uppercase tracking-wider">
							Update Master Plan?
						</span>
						<span className="text-[8px] font-bold text-foreground/40 uppercase">
							Saves weights for next week
						</span>
					</div>
				</div>

				<button
					data-tour="finish-workout"
					onClick={handleSubmit}
					disabled={isSubmitting}
					className={cn(
						"w-full md:w-auto px-10 py-4 md:py-3 rounded-2xl font-black text-xs uppercase tracking-[0.2em] transition-all flex items-center justify-center",
						showSuccess
							? "bg-emerald-500 text-white"
							: "bg-brand-primary text-black hover:scale-105 active:scale-95 shadow-[0_20px_40px_rgba(249,115,22,0.3)]",
					)}>
					{isSubmitting ? (
						<Loader2 className="w-5 h-5 animate-spin" />
					) : showSuccess ? (
						<>
							<CheckCircle2 className="w-5 h-5 mr-2" /> All Done!
						</>
					) : (
						<div className="flex flex-col items-center">
							{sessionStats.stats.prsHit.length > 0 && (
								<div className="flex items-center space-x-1 mb-1 animate-pulse">
									<Trophy className="w-3 h-3 text-white" />
									<span className="text-[8px] font-black text-white uppercase">
										{sessionStats.stats.prsHit.length} PRs Hit!
									</span>
								</div>
							)}
							<div className="flex items-center">
								<Save className="w-5 h-5 mr-2" /> Complete Workout
							</div>
						</div>
					)}
				</button>
			</GlassCard>
		);

		const totalSets = exercises.reduce(
			(acc, ex: any) => acc + (ex.isDone && !ex.isSkipped ? ex.sets.length : 0),
			0,
		);
		const totalVolume = exercises.reduce(
			(acc, ex: any) =>
				acc +
				(ex.isDone && !ex.isSkipped
					? ex.sets.reduce(
							(sAcc: any, s: any) => sAcc + (s.weight || 0) * (s.reps || 0),
							0,
						)
					: 0),
			0,
		);

		// Work-based estimation (ignores timer inaccuracies)
		// Approx: 1 kcal per 25kg moved + 4 kcal per set for setup/movement
		const caloriesBurned = Math.round(totalVolume / 25 + totalSets * 4);

		const celebrationStats = {
			exercises: exercises.filter((ex: any) => ex.isDone && !ex.isSkipped)
				.length,
			totalSets,
			totalReps: exercises.reduce(
				(acc, ex: any) =>
					acc +
					(ex.isDone && !ex.isSkipped
						? ex.sets.reduce((sAcc: any, s: any) => sAcc + (s.reps || 0), 0)
						: 0),
				0,
			),
			calories: caloriesBurned,
		};

		const celebrationExerciseDetails = exercises
			.filter((ex: any) => ex.isDone && !ex.isSkipped)
			.map((ex: any) => {
				const def = allExercises.find(
					(d) => d.name.toLowerCase() === ex.name.toLowerCase(),
				);
				return {
					name: ex.name,
					sets: ex.sets,
					isPR: ex.isNewPR,
					muscleGroup: def?.muscleGroup,
				};
			});

		const muscleGroupsTrained = [
			...new Set(
				celebrationExerciseDetails.map((ex) => ex.muscleGroup).filter(Boolean),
			),
		] as string[];

		const unfinishedCount = exercises.filter(
			(ex) => !(ex as any).isDone,
		).length;

		return (
			<PageWithSidebar>
				<Confetti trigger={triggerConfetti} />
				{showCelebration && (
					<WorkoutCelebration
						stats={celebrationStats}
						exerciseDetails={celebrationExerciseDetails}
						muscleGroups={muscleGroupsTrained}
						splitName={splitName}
						onClose={() => {
							setShowCelebration(false);
							if (tour) {
								setShowFirstWorkoutSummary(true);
							}
						}}
						targetUrl={tour ? "" : "/"}
						logId={savedLogId || undefined}
						exercises={exercises}
						durationSeconds={sessionStats.stats.elapsedSeconds}
						prsHit={sessionStats.stats.prsHit}
						bodyWeight={bodyWeight}
					/>
				)}

				{showFirstWorkoutSummary && (
					<FirstWorkoutSummary
						stats={{
							totalVolume,
							totalSets,
							totalReps: celebrationStats.totalReps,
							durationSeconds: sessionStats.stats.elapsedSeconds,
						}}
						trainedMuscles={muscleGroupsTrained}
						onClose={() => setShowFirstWorkoutSummary(false)}
					/>
				)}

				<CoachMarkOverlay
					isActive={coachMarks.isActive}
					currentStep={coachMarks.currentStep}
					currentStepIdx={coachMarks.currentStepIdx}
					totalSteps={coachMarks.totalSteps}
					targetRect={coachMarks.targetRect}
					onNext={coachMarks.nextStep}
					onPrev={coachMarks.prevStep}
					onSkip={coachMarks.skipTour}
				/>

				{showCompleteConfirm && (
					<div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
						<div
							className="absolute inset-0 bg-black/90 backdrop-blur-md"
							onClick={() => setShowCompleteConfirm(false)}
						/>
						<div className="bg-background border border-foreground/10 rounded-2xl p-6 max-w-sm w-full relative z-[101] space-y-6 shadow-2xl">
							<div className="space-y-2 text-center">
								<h3 className="text-lg font-black text-foreground uppercase tracking-tight">
									Finish Early?
								</h3>
								<p className="text-sm font-medium text-foreground/60">
									{unfinishedCount} exercise{unfinishedCount !== 1 ? "s" : ""}{" "}
									not logged — finish anyway?
								</p>
							</div>
							<div className="flex gap-3">
								<button
									onClick={() => setShowCompleteConfirm(false)}
									className="flex-1 py-3 rounded-xl border border-foreground/10 text-foreground/60 hover:text-foreground hover:border-foreground/20 transition-all text-[10px] font-black uppercase tracking-widest">
									Keep Going
								</button>
								<button
									onClick={doSaveWorkout}
									className="flex-1 py-3 rounded-xl bg-brand-primary text-black font-black text-[10px] uppercase tracking-widest hover:scale-105 active:scale-95 transition-all shadow-[0_10px_20px_rgba(249,115,22,0.3)]">
									Finish Anyway
								</button>
							</div>
						</div>
					</div>
				)}

				<SessionLayout
					title={splitName || "Session"}
					subtitle={`Week ${weekNumber} • ${DAYS[dayOfWeek]}`}
					onBack={activeMode === "MANUAL_LOG" ? () => setStep(0) : undefined}
					footer={footer}
					exercises={exercises}
					completedCount={completedCount}
					totalCount={totalCount}
					progress={progress}
					date={effectiveDate}
					mode={activeMode}
					timer={activeMode === "LIVE_SESSION" ? timer : null}
					stats={sessionStats.stats}>
					<GlassCard className="flex items-center justify-between p-4 px-6 border-brand-primary/10 bg-brand-primary/5">
						<div className="flex items-center space-x-3">
							<span className="text-sm font-bold text-foreground uppercase tracking-widest">
								Body Weight
							</span>
							<span className="text-lg font-black text-brand-primary">
								{bodyWeight && bodyWeight > 0 ? (
									<>
										{bodyWeight}{" "}
										<span className="text-xs text-foreground/40">KG</span>
									</>
								) : (
									<span className="text-xs text-foreground/40 font-bold uppercase tracking-wider">
										Not Recorded
									</span>
								)}
							</span>
						</div>
						<button
							onClick={() => setStep(1)}
							className="p-2 text-foreground/40 hover:text-brand-primary transition-colors rounded-lg hover:bg-brand-primary/10 flex items-center space-x-2">
							{bodyWeight && bodyWeight > 0 ? (
								<>
									<Edit2 className="w-4 h-4" />
									<span className="text-[10px] items-center font-bold uppercase tracking-wider hidden sm:inline-block">
										Edit
									</span>
								</>
							) : (
								<>
									<Plus className="w-4 h-4" />
									<span className="text-[10px] items-center font-bold uppercase tracking-wider">
										Add
									</span>
								</>
							)}
						</button>
					</GlassCard>

					<div className="space-y-4">
						<div className="flex items-center space-x-2 ml-2 mb-2">
							<Dumbbell className="w-4 h-4 text-brand-primary" />
							<h3 className="text-xs font-black text-foreground uppercase tracking-widest">
								Exercises
							</h3>
						</div>
						{exercises.map((ex, exIndex) => (
							<GlassCard
								key={ex.exerciseId}
								className={cn(
									"p-4 px-5 flex items-center justify-between gap-4 group transition-all duration-300",
									ex.isSkipped
										? "border-foreground/10 bg-foreground/5 opacity-60"
										: (ex as any).isDone
											? "!border-emerald-500/20 !bg-emerald-500/5 shadow-none"
											: "hover:bg-foreground/5 shadow-xl",
								)}>
								<div className="flex items-center gap-3">
									<div className="flex flex-col items-center space-y-0.5 mr-1">
										<button
											onClick={(e) => {
												e.stopPropagation();
												moveExercise(exIndex, "up");
											}}
											disabled={exIndex === 0}
											className="p-0.5 text-foreground/20 hover:text-brand-primary transition-colors disabled:opacity-20 disabled:cursor-not-allowed">
											<ChevronUp className="w-3 h-3" />
										</button>
										<button
											onClick={(e) => {
												e.stopPropagation();
												moveExercise(exIndex, "down");
											}}
											disabled={exIndex === exercises.length - 1}
											className="p-0.5 text-foreground/20 hover:text-brand-primary transition-colors disabled:opacity-20 disabled:cursor-not-allowed">
											<ChevronDown className="w-3 h-3" />
										</button>
									</div>
									<div>
										<h4 className="text-sm font-black text-foreground">
											{ex.name}
											{ex.isSkipped && (
												<span className="ml-2 text-[8px] px-1.5 py-0.5 rounded-md bg-foreground/10 text-foreground/60 uppercase tracking-widest">
													Skipped
												</span>
											)}
										</h4>
										<p className="text-[10px] font-bold text-foreground/40 uppercase tracking-widest">
											{ex.targetSets} Sets • {ex.targetReps} Reps
										</p>
									</div>
								</div>
								<div className="flex items-center gap-2">
								{canSwap(ex, exIndex) && (
										<button
											onClick={() => setSwapIndex(exIndex)}
											className="p-2 text-foreground/20 hover:text-brand-primary transition-colors rounded-lg hover:bg-brand-primary/10"
											aria-label={`Swap ${ex.name}`}>
											<ArrowLeftRight className="w-4 h-4" />
										</button>
									)}
									{!ex.isDone && (
										<button
											onClick={() => handleSkipExercise(exIndex)}
											disabled={isSubmittingExercise}
											className="p-2 text-foreground/20 hover:text-rose-500 transition-colors rounded-lg hover:bg-rose-500/10"
											title="Skip Exercise">
											<Trash2 className="w-4 h-4" />
										</button>
									)}
									<button
										onClick={() => {
											setActiveExerciseIndex(exIndex);
											setStep(3);
										}}
										className={cn(
											"w-[125px] flex items-center justify-center px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap",
											(ex as any).isDone
												? "bg-foreground/5 text-foreground/40 hover:bg-foreground/10"
												: "bg-brand-primary text-black shadow-[0_0_15px_rgba(249,115,22,0.2)] hover:scale-105 active:scale-95",
										)}>
										{ex.isDone ? (activeMode === "MANUAL_LOG" ? "Edit" : "Log Again") : "Log"}
										{(!ex as any).isDone ? null : (
											<ArrowRight className="w-3 h-3 ml-2 shrink-0" />
										)}
									</button>
								</div>
							</GlassCard>
						))}
					</div>
					{swapModal}
				</SessionLayout>
			</PageWithSidebar>
		);
	}

	if (step === 3 && activeExerciseIndex !== null) {
		const ex = exercises[activeExerciseIndex];
		const canAdjustPlateau =
			!ex.isDone && ex.sets.some((set) => !set.completed);
		const footer = (
			<GlassCard className="max-w-3xl mx-auto flex flex-col gap-3 p-4 shadow-[0_-20px_40px_rgba(0,0,0,0.2)] border-foreground/10 backdrop-blur-xl">
				<div className="flex items-center justify-center gap-3 w-full text-center">
					<div className="w-9 h-9 rounded-xl bg-brand-primary/10 flex items-center justify-center shrink-0">
						<Dumbbell className="w-4 h-4 text-brand-primary" />
					</div>
					<div className="flex flex-col items-center justify-center text-center min-w-0">
						<span className="text-xs font-black text-foreground uppercase tracking-wider truncate">
							{ex.name}
						</span>
						<span className="text-[9px] font-bold text-foreground/40 uppercase tracking-widest">
							{ex.sets.filter((s) => s.completed).length} of {ex.sets.length}{" "}
							Sets Completed
						</span>
					</div>
				</div>

				<div className="flex items-center gap-3 w-full">
					<button
						type="button"
						onClick={() => setStep(2)}
						className="glass-button h-12 px-4 rounded-2xl border-foreground/10 flex items-center justify-center gap-2 shrink-0 hover:bg-foreground/5 transition-all text-xs font-bold uppercase tracking-wider"
						title="Back to workout">
						<ChevronLeft className="w-5 h-5 text-foreground" />
						<span className="hidden sm:inline text-foreground/70">Back</span>
					</button>

					<button
						onClick={handleSingleExerciseSubmit}
						disabled={isSubmittingExercise}
						className="flex-1 h-12 px-6 rounded-2xl font-black text-xs uppercase tracking-[0.2em] transition-all flex items-center justify-center bg-brand-primary text-black hover:scale-[1.01] active:scale-95 shadow-[0_0_20px_rgba(249,115,22,0.3)]">
						{isSubmittingExercise ? (
							<Loader2 className="w-5 h-5 animate-spin" />
						) : (
							<>
								<CheckCircle2 className="w-4 h-4 mr-2" /> Save Exercise
							</>
						)}
					</button>
				</div>
			</GlassCard>
		);

		return (
			<PageWithSidebar>
				<SessionLayout
					timer={activeMode === "LIVE_SESSION" ? timer : null}
					hideTopBar
					footer={footer}
					exercises={exercises}
					completedCount={completedCount}
					totalCount={totalCount}
					progress={progress}
					date={effectiveDate}
					mode={activeMode}
					stats={sessionStats.stats}>
					<GlassCard className="space-y-6 p-6">
						<div className="flex items-center justify-between border-b border-foreground/5 pb-4">
							<div className="flex flex-col gap-1">
								{(ex as any).isNewPR ? (
									<div className="flex items-center bg-emerald-500/10 border border-emerald-500/20 px-2 py-1 rounded-lg m-0 w-fit">
										<Trophy className="w-3 h-3 text-emerald-500 mr-1.5" />
										<span className="text-[10px] font-black text-emerald-500 uppercase tracking-tighter">
											NEW RECORD: {ex.pr} KG{" "}
											{(ex as any).prReps > 0 ? `× ${(ex as any).prReps}` : ""}
										</span>
									</div>
								) : ex.pr && ex.pr > 0 ? (
									<div className="flex items-center bg-brand-primary/10 border border-brand-primary/20 px-2 py-1 rounded-lg m-0 w-fit">
										<Trophy className="w-3 h-3 text-brand-primary mr-1.5" />
										<span className="text-[10px] font-black text-brand-primary uppercase tracking-tighter">
											PR: {ex.pr} KG{" "}
											{(ex as any).prReps > 0 ? `× ${(ex as any).prReps}` : ""}
										</span>
									</div>
								) : (
									<div />
								)}
							</div>
							{plateauDetected &&
								(canAdjustPlateau ? (
									<button
										type="button"
										onClick={() => setPlateauModalIndex(activeExerciseIndex)}
										title="Review plateau options"
										className="flex items-center gap-1 rounded-full border border-amber-400/20 bg-amber-400/10 px-2 py-0.5 text-[10px] font-medium text-amber-400 transition-colors hover:bg-amber-400/15 animate-in fade-in slide-in-from-right-2 duration-500">
										⚠ No progress in 3 sessions
									</button>
								) : (
									<span className="flex items-center gap-1 text-[10px] font-medium text-amber-400 bg-amber-400/10 border border-amber-400/20 rounded-full px-2 py-0.5 animate-in fade-in slide-in-from-right-2 duration-500">
										⚠ No progress in 3 sessions
									</span>
								))}
						</div>

						<div className="flex items-start justify-between gap-4">
							<div>
								<h2 className="text-lg font-black text-foreground tracking-tight">
									{ex.name}
								</h2>
								<p className="text-[10px] font-bold text-foreground/40 uppercase tracking-widest">
									Target: {ex.targetSets} Sets • {ex.targetReps} Reps
								</p>
							</div>
							{canSwap(ex, activeExerciseIndex) && (
								<button
									onClick={() => setSwapIndex(activeExerciseIndex)}
									className="flex items-center space-x-1.5 px-3 py-2 rounded-xl border-2 border-brand-primary/30 text-brand-primary hover:bg-brand-primary/10 transition-colors shrink-0"
									aria-label={`Swap ${ex.name}`}>
									<ArrowLeftRight className="w-3.5 h-3.5" />
									<span className="text-[10px] font-black uppercase tracking-widest">
										Swap
									</span>
								</button>
							)}
						</div>

						<div data-tour="warmup-panel">
							<WarmupSetsPanel
								workingWeight={ex.sets[0]?.weight}
								repsField={ex.sets[0]?.reps ?? ex.targetReps}
								mode={activeMode}
							/>
						</div>

						<div className="space-y-3">
							<div className="grid grid-cols-12 gap-4 text-[10px] font-black text-foreground/20 uppercase tracking-[0.2em] px-2">
								<div className="col-span-1">Set</div>
								<div className="col-span-4 text-center">Weight</div>
								<div className="col-span-3 text-center">Reps</div>
								<div className="col-span-4 text-right pr-4">Status</div>
							</div>

							{ex.sets.map((set, setIndex) => (
								<div
									key={setIndex}
									data-tour={setIndex === 0 ? "set-inputs" : undefined}
									className="grid grid-cols-12 gap-3 items-center group">
									<div className="col-span-1 text-xs font-black text-foreground/40">
										{setIndex + 1}
									</div>
									<div className="col-span-4">
										<input
											type="number"
											aria-label={`Set ${setIndex + 1} weight`}
											ref={setIndex === 0 ? firstWeightInput : undefined}
											placeholder="0"
											value={set.weight || ""}
											onChange={(e) =>
												updateSet(
													activeExerciseIndex,
													setIndex,
													"weight",
													Number(e.target.value),
												)
											}
											className="w-full bg-foreground/5 border border-foreground/10 rounded-xl px-4 py-3 text-center font-bold text-foreground outline-none focus:bg-foreground/10 focus:border-brand-primary/50 transition-all font-mono"
										/>
									</div>
									<div className="col-span-3">
										<input
											type="number"
											aria-label={`Set ${setIndex + 1} reps`}
											value={set.reps || ""}
											onChange={(e) =>
												updateSet(
													activeExerciseIndex,
													setIndex,
													"reps",
													Number(e.target.value),
												)
											}
											className="w-full bg-foreground/5 border border-foreground/10 rounded-xl px-4 py-3 text-center font-bold text-foreground outline-none focus:bg-foreground/10 focus:border-brand-primary/50 transition-all font-mono"
										/>
									</div>
									<div className="col-span-4 flex items-center justify-end gap-2 pr-1">
										<button
											data-tour={setIndex === 0 ? "set-complete" : undefined}
											onClick={() =>
												updateSet(
													activeExerciseIndex,
													setIndex,
													"completed",
													!set.completed,
												)
											}
											className={cn(
												"w-10 h-10 rounded-xl border-2 flex items-center justify-center transition-all",
												set.completed
													? "bg-brand-primary border-brand-primary text-black shadow-[0_0_15px_rgba(249,115,22,0.4)]"
													: "bg-brand-primary/5 border-brand-primary/20 text-brand-primary/50 hover:border-brand-primary/50 hover:bg-brand-primary/10",
											)}>
											<CheckCircle2
												className={cn(
													"w-5 h-5",
													set.completed ? "opacity-100" : "opacity-100",
												)}
											/>
										</button>
										<button
											onClick={() => removeSet(activeExerciseIndex, setIndex)}
											className="w-10 h-10 rounded-xl border-2 border-rose-500/10 bg-rose-500/10 flex items-center justify-center text-rose-500 hover:bg-rose-500/20 transition-all">
											<Trash2 className="w-4 h-4" />
										</button>
									</div>
								</div>
							))}
						</div>

						<button
							onClick={() => addSet(activeExerciseIndex)}
							className="w-full py-3 rounded-xl border border-dashed border-foreground/10 text-foreground/40 hover:text-foreground hover:bg-foreground/5 hover:border-foreground/20 transition-all flex items-center justify-center text-[10px] font-black uppercase tracking-widest">
							<Plus className="w-3 h-3 mr-2" /> Add Set
						</button>
					</GlassCard>

					<ExerciseHistoryCard
						key={`${ex.name}|${ex.exerciseId || ""}`}
						exerciseName={ex.name}
						exerciseId={ex.exerciseId}
						beforeDate={effectiveDate}
						onPlateauDetected={activeMode === "LIVE_SESSION" ? handlePlateauDetected : undefined}
						onCopySets={activeMode === "MANUAL_LOG" ? (sets) => {
							setExercises((current) => current.map((exercise, index) =>
								index === activeExerciseIndex ? {
									...exercise,
									isSkipped: false,
									sets: sets.map((set) => ({ ...set, completed: true })),
								} : exercise));
							firstWeightInput.current?.focus();
						} : undefined}
					/>
					{plateauModal}
					{swapModal}
				</SessionLayout>
			</PageWithSidebar>
		);
	}

	return (
		<div className="flex items-center justify-center min-h-[60vh]">
			<div className="text-center space-y-4">
				<Loader2 className="w-10 h-10 animate-spin text-brand-primary mx-auto" />
				<p className="text-xs font-bold text-foreground/40 uppercase tracking-[0.2em]">
					Loading Workout...
				</p>
			</div>
		</div>
	);
}

const SessionLayout = ({
	title,
	subtitle,
	onBack,
	footer,
	children,
	maxWidth = "",
	exercises,
	completedCount,
	totalCount,
	progress,
	date,
	mode,
	timer,
	stats,
	hideTopBar = false,
}: {
	title?: string;
	subtitle?: string;
	onBack?: () => void;
	hideTopBar?: boolean;
	footer?: React.ReactNode;
	children: React.ReactNode;
	maxWidth?: string;
	exercises: Exercise[];
	completedCount: number;
	totalCount: number;
	progress: number;
	date?: string;
	mode: WorkoutMode;
	timer: any;
	stats?: any;
}) => (
	<div
		className={cn(
			maxWidth,
			"mx-auto space-y-6",
			hideTopBar && footer ? "pb-48" : "pb-12",
			hideTopBar ? "pt-2" : "pt-4",
		)}>
		{stats && <PRsFeedDisplay prsHit={stats.prsHit} variant="mobile-toast" />}
		<div className="space-y-6">
			{date && date !== format(new Date(), "yyyy-MM-dd") && (
				<div className="bg-brand-primary/10 border border-brand-primary/20 rounded-2xl p-4 flex items-center justify-between mb-2">
					<div className="flex items-center space-x-3">
						<div className="w-8 h-8 rounded-xl bg-brand-primary/20 flex items-center justify-center">
							<Save className="w-4 h-4 text-brand-primary" />
						</div>
						<div>
							<p className="text-[10px] font-black text-brand-primary uppercase tracking-widest">
								Historical Logging
							</p>
							<p className="text-xs font-bold text-foreground/60 uppercase">
								Recording Session for{" "}
								{format(new Date(`${date}T00:00:00`), "d MMMM ''yy")}
							</p>
						</div>
					</div>
				</div>
			)}
			{!hideTopBar && (
				<div className="flex justify-between items-center">
					{onBack ? (
						<button
							onClick={onBack}
							aria-label="Back"
							className="glass-button w-10 h-10 rounded-xl border-foreground/10 flex items-center justify-center">
							<ChevronLeft className="w-5 h-5 text-foreground" />
						</button>
					) : (
						<Link
							href="/"
							className="glass-button w-10 h-10 rounded-xl border-foreground/10 flex items-center justify-center">
							<ChevronLeft className="w-5 h-5 text-foreground" />
						</Link>
					)}
					<div className="text-center w-full">
						{subtitle && (
							<p className="text-[10px] font-black text-brand-primary uppercase tracking-[0.2em] mb-1">
								{subtitle}
							</p>
						)}
						{title && (
							<h1 className="text-xl line-clamp-1 text-center font-black text-foreground uppercase tracking-wider">
								{title}
							</h1>
						)}
					</div>
				</div>
			)}

			{/* Segmented Progress Bar */}
			{mode !== "MANUAL_LOG" && (
				<div className="px-2 space-y-3">
					<div className="flex justify-between items-center text-[10px] font-black uppercase tracking-widest text-foreground/40">
						<span>Progress</span>
						<span className="text-brand-primary">
							{completedCount} / {totalCount} Exercises
						</span>
					</div>
					<div className="flex gap-1.5 h-1.5 w-full">
						{exercises.map((ex, idx) => (
							<div
								key={idx}
								className={cn(
									"h-full flex-1 rounded-full transition-all duration-500 ease-out",
									(ex as any).isDone
										? "bg-brand-primary shadow-[0_0_10px_rgba(249,115,22,0.4)]"
										: "bg-foreground/5 border border-foreground/5",
								)}
							/>
						))}
					</div>
				</div>
			)}
		</div>

		{children}

		{footer && (
			<div
				className={cn(
					"fixed mb-0 bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-background via-background/80 to-transparent z-40 transition-all duration-300",
				)}>
				{footer}
			</div>
		)}

		{timer && (
			<div data-tour="rest-timer">
				<RestTimerBar
					secondsLeft={timer.secondsLeft}
					totalDuration={timer.totalDuration}
					isRunning={timer.isRunning}
					onSkip={timer.skip}
					onAdjust={timer.adjust}
				/>
			</div>
		)}
	</div>
);
