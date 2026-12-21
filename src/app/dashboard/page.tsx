import { ArrowRight, CalendarDays, CheckCircle2, ChevronDown, Coffee, Dumbbell, Play, Trophy } from "lucide-react";
import { format, parseISO } from "date-fns";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { getPlanByDate, getActivePlanInfo } from "@/app/actions/plan";
import { getTodayWorkoutLog, getThisWeekWeightData } from "@/app/actions/logs";
import { getWorkoutCalendar } from "@/app/actions/workout-calendar";
import { getCustomWorkoutPlan } from "@/app/actions/custom-workout";
import { getStreakData, getWeekSnapshot, getNextPlannedWorkout } from "@/app/actions/analytics";
import { getOnboardingProfile } from "@/app/actions/profile";
import { getYesterdayMissedWorkout } from "@/app/actions/merge";
import { getOnboardingState } from "@/app/actions/onboarding";
import { CoolDownStretches } from "@/components/CoolDownStretches";
import { DashboardWeek } from "@/components/dashboard/DashboardWeek";
import { MuscleRecoveryDashCard } from "@/components/dashboard/MuscleRecoveryDashCard";
import { SleepTracker } from "@/components/dashboard/SleepTracker";
import { WeightTimelineWidget } from "@/components/dashboard/WeightTimelineWidget";
import { WorkoutMergePrompt } from "@/components/dashboard/WorkoutMergePrompt";
import { Header } from "@/components/Header";
import PageWithSidebar from "@/components/layout/PageWithSidebar";
import OnboardingBanner from "@/components/onboarding/OnboardingBanner";
import { StartFirstSessionCard } from "@/components/onboarding/StartFirstSessionCard";
import { HomeSidebar } from "@/components/sidebar/HomeSidebar";
import { authOptions } from "@/lib/auth";
import { mondayOf, shiftDay } from "@/lib/calendar-week";
import { getUserToday } from "@/lib/user-day";
import { exerciseNameKey } from "@/lib/workout-exercises";
import { cn } from "@/lib/utils";
import styles from "./dashboard.module.css";
import trainingArtwork from "../../../public/assets/dashboard-training.webp";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
	const session = await getServerSession(authOptions);
	const userId = (session?.user as { id?: string } | undefined)?.id;
	if (!userId) redirect("/auth/signin");

	const [today, onboardingState] = await Promise.all([
		getUserToday(),
		getOnboardingState(userId).catch(() => ({ status: "INERT" as const })),
	]);
	if (onboardingState.status === "FIRST_RUN") redirect("/onboarding/first-session");

	const userName = session?.user?.name?.split(" ")[0] || "there";
	const tomorrow = shiftDay(today, 1);
	const month = today.slice(0, 7);
	const monday = mondayOf(today);
	const sunday = shiftDay(monday, 6);
	const adjacentMonth = [monday, sunday].map((day) => day.slice(0, 7)).find((weekMonth) => weekMonth !== month);

	const [
		plan,
		activePlan,
		todayLog,
		customWorkout,
		streak,
		calendar,
		adjacentCalendar,
		weekSnapshot,
		nextWorkout,
		profile,
		tomorrowPlan,
		missedWorkout,
		weight,
	] = await Promise.all([
		getPlanByDate(today, userId),
		getActivePlanInfo(today),
		getTodayWorkoutLog(today, userId),
		getCustomWorkoutPlan(today).catch(() => null),
		getStreakData(userId),
		getWorkoutCalendar(month).catch(() => null),
		adjacentMonth ? getWorkoutCalendar(adjacentMonth).catch(() => null) : null,
		getWeekSnapshot(userId),
		getNextPlannedWorkout(userId),
		getOnboardingProfile().catch(() => null),
		getPlanByDate(tomorrow, userId),
		getYesterdayMissedWorkout().catch(() => null),
		getThisWeekWeightData(userId, today),
	]);

	const exerciseNames = [
		...(plan?.exercises?.map(({ name }) => name) ?? []),
		...(customWorkout?.exerciseNames ?? []),
	];
	const exerciseCount = new Set(exerciseNames.map(exerciseNameKey)).size;
	const hasWorkout = exerciseCount > 0;
	const hasLog = Boolean(todayLog?.exercises?.length);
	const isFirstWorkoutUser = onboardingState.status === "SKIPPED";
	const showFirstSession = isFirstWorkoutUser && !hasLog && !hasWorkout && !activePlan;
	const showOnboardingBanner = !isFirstWorkoutUser && profile?.onboardingComplete !== true && profile?.bannerDismissed !== true;
	const tomorrowWorkout = tomorrowPlan?.exercises?.length
		? { name: tomorrowPlan.splitName || "Workout", day: "Tomorrow", href: `/workout?mode=LIVE_SESSION&date=${tomorrow}` }
		: nextWorkout && nextWorkout.scheduledDay !== "Today"
			? { name: nextWorkout.name, day: nextWorkout.scheduledDay, href: "/plan" }
			: null;
	const showNextWorkout = tomorrowWorkout && (hasLog || !hasWorkout);

	const workout = hasLog
		? { title: "Workout logged", detail: todayLog?.splitName || todayLog?.name || "Today’s session", href: "/workout?mode=MANUAL_LOG", action: "Edit log", icon: CheckCircle2 }
		: hasWorkout
			? { title: plan?.splitName || (plan?.exercises?.length ? "Planned workout" : "Custom workout"), detail: `${exerciseCount} ${exerciseCount === 1 ? "exercise" : "exercises"}`, href: "/workout?mode=LIVE_SESSION", action: "Start workout", icon: Dumbbell }
			: activePlan?.isCompleted
				? { title: "Cycle complete", detail: activePlan.name, href: `/plan/${activePlan.id}/report`, action: "View report", icon: Trophy }
				: activePlan?.hasStarted
					? { title: "Rest day", detail: "No workout scheduled today", icon: Coffee }
					: activePlan
						? { title: activePlan.name, detail: `Starts ${format(parseISO(activePlan.startDate), "d MMM")}`, href: "/plan", action: "View plan", icon: CalendarDays }
						: { title: "No training plan yet", detail: "Choose a plan to schedule workouts", href: "/plan", action: "Choose a plan", icon: Dumbbell };
	const WorkoutIcon = workout.icon;
	const readyToTrain = hasWorkout && !hasLog;

	return (
		<div className="flex flex-col">
			<Header title={`Hi, ${userName}`} subtitle={format(parseISO(today), "EEEE, d MMMM")} />

			<main className="-mt-5 w-full flex-1 px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] md:mt-0 md:px-6 md:pb-12">
				<PageWithSidebar
					sidebar={
						<HomeSidebar
							streakData={streak}
							workoutCalendar={calendar}
							todayDateStr={today}
							weekSnapshot={weekSnapshot}
							nextWorkout={nextWorkout}
							isFirstWorkoutUser={isFirstWorkoutUser}
						/>
					}
				>
					<div className="space-y-6 md:space-y-8">
						<section aria-labelledby="dashboard-today-title" className="space-y-3">
							{showFirstSession ? (
								<>
									<h2 id="dashboard-today-title" className="px-1 font-display text-xl font-bold tracking-tight">Today</h2>
									<StartFirstSessionCard />
								</>
							) : (
								<div className={cn(
									styles.hero,
									"rounded-[1.65rem] border border-white/10 text-white",
									!readyToTrain && styles.heroIdle,
								)}>
									{readyToTrain && (
										<div aria-hidden="true" className={styles.heroArtwork}>
											<Image src={trainingArtwork} alt="" fill unoptimized preload className="object-cover object-right" />
										</div>
									)}
									<div className={cn("relative flex flex-col p-4 sm:p-6 md:p-7", readyToTrain && "min-h-57 sm:min-h-64")}>
										<div className="flex items-center justify-between gap-2">
											<h2 id="dashboard-today-title" className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-orange-200">
												<WorkoutIcon aria-hidden="true" className="size-4" />
												{readyToTrain ? "Today’s workout" : "Today"}
											</h2>
											{(hasWorkout || hasLog || (activePlan?.hasStarted && !activePlan.isCompleted)) && (
												<Link href="/plan" className="-my-1.5 inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-white/[0.17] bg-black/35 px-3 text-xs font-semibold text-white hover:bg-black/55">
													View plan
													<ArrowRight aria-hidden="true" className="size-3.5" />
												</Link>
											)}
										</div>
										<div className={cn("mt-4", readyToTrain && "mt-auto pt-7")}>
											<h3 className={cn(
												"font-display font-bold leading-[0.98] tracking-[-0.055em] text-balance",
												readyToTrain ? "max-w-[84%] text-[clamp(2.4rem,10vw,3.75rem)]" : "text-3xl sm:text-4xl",
											)}>
												{workout.title}
											</h3>
											<p className="mt-2.5 text-sm font-medium text-white/80">
												{workout.detail}
												{readyToTrain && plan?.weekNumber && <span> · Week {plan.weekNumber}</span>}
											</p>
										</div>
										{workout.href && (
											<Link href={workout.href} className={cn(
												"mt-4 inline-flex min-h-12 items-center gap-3 self-start rounded-full px-4 text-sm font-bold transition-colors sm:px-5",
												readyToTrain ? "bg-[#ff9855] text-[#241208] hover:bg-[#ffae7b]" : "border border-white/15 bg-white/10 text-white hover:bg-white/20",
											)}>
												{readyToTrain && <Play aria-hidden="true" className="size-3.5 fill-current" />}
												{workout.action}
												<ArrowRight aria-hidden="true" className="size-4" />
											</Link>
										)}
									</div>
									{hasLog && todayLog?.aiSummary && (
										<details className="group/cooldown border-t border-white/15 px-4 sm:px-6">
											<summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-lg text-sm font-medium [&::-webkit-details-marker]:hidden">
												Cooldown
												<ChevronDown aria-hidden="true" className="size-4 transition-transform group-open/cooldown:rotate-180" />
											</summary>
											<div className="pb-4 text-foreground"><div className="rounded-2xl bg-background"><CoolDownStretches summary={todayLog.aiSummary} /></div></div>
										</details>
									)}
									{showNextWorkout && (
										<Link href={tomorrowWorkout.href} className="flex min-h-12 items-center gap-2 border-t border-white/15 px-4 py-2 text-sm hover:bg-white/10 sm:px-6">
											<span className="shrink-0 text-white/70">Next up</span>
											<span className="min-w-0 flex-1 font-semibold">{tomorrowWorkout.name} · {tomorrowWorkout.day}</span>
											<ArrowRight aria-hidden="true" className="size-4 shrink-0 text-orange-200" />
										</Link>
									)}
								</div>
							)}
							{!hasLog && hasWorkout && missedWorkout?.hasMissed && (
								<WorkoutMergePrompt yesterdaySplitName={missedWorkout.splitName} />
							)}
						</section>

						<section aria-labelledby="daily-check-in-title" className="space-y-2.5">
							<h2 id="daily-check-in-title" className="px-1 font-display text-xl font-bold tracking-tight">Daily check-in</h2>
							<div className="grid grid-cols-2 gap-2.5 lg:block lg:space-y-5">
								<SleepTracker />
								<WeightTimelineWidget data={weight} profile={profile} today={today} />
							</div>
						</section>

						<DashboardWeek today={today} calendar={calendar} adjacentCalendar={adjacentCalendar} streak={streak.currentStreak} />

						<MuscleRecoveryDashCard />

						{showOnboardingBanner && <OnboardingBanner />}
					</div>
				</PageWithSidebar>
			</main>
		</div>
	);
}
