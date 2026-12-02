import { getPlanReport } from "@/app/actions/plan";
import { Header } from "@/components/Header";
import { differenceInCalendarDays, format } from "date-fns";
import { GlassCard } from "@/components/ui/GlassCard";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
	ChevronLeft,
	Trophy,
	Activity,
	TrendingUp,
	TrendingDown,
	Dumbbell,
	Flame,
	Timer,
	Repeat2,
	Calendar,
	CalendarRange,
	Medal,
	BarChart3,
	Target,
	Layers3,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PlanCalendar } from "./PlanCalendar";
import { AdherenceRing } from "./AdherenceRing";
import { BodyWeightTrend, ExerciseProgress, MuscleBreakdown, PlanRecap, WeeklyConsistency, WorkloadChart } from "./ReportWidgets";
import { MiniSparkline } from "./MiniSparkline";

const fmtCompact = (n: number) =>
	n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`;

function StatTile({
	icon: Icon,
	label,
	value,
	unit,
	children,
	className,
}: {
	icon: LucideIcon;
	label: string;
	value: string;
	unit?: string;
	children?: React.ReactNode;
	className?: string;
}) {
	return (
		<GlassCard className={`p-4 md:p-5 flex flex-col ${className ?? ""}`}>
			<div className="w-9 h-9 rounded-xl bg-brand-primary/10 flex items-center justify-center mb-3">
				<Icon className="w-4.5 h-4.5 text-brand-primary" />
			</div>
			<p className="text-[10px] font-black uppercase text-foreground/40 tracking-widest">
				{label}
			</p>
			<div className="mt-1 flex items-baseline gap-1">
				<span className="text-2xl font-black text-foreground tabular-nums leading-none">
					{value}
				</span>
				{unit && (
					<span className="text-[10px] font-bold text-foreground/40 uppercase">
						{unit}
					</span>
				)}
			</div>
			{children}
		</GlassCard>
	);
}

export default async function PlanReportPage({
	params,
}: {
	params: Promise<{ planId: string }>;
}) {
	const { planId } = await params;

	const report = await getPlanReport(planId);

	if (!report) {
		redirect("/plan");
	}

	const titleNode = (
		<div className="flex items-center space-x-4 h-full">
			<Link
				href={`/plan/${planId}`}
				className="glass-button w-10 h-10 rounded-xl border-foreground/10 flex items-center justify-center hover:bg-foreground/5 transition-colors">
				<ChevronLeft className="w-5 h-5 text-foreground" />
			</Link>
			<h1 className="text-xl font-black text-foreground tracking-tight line-clamp-1">
				Plan Report
			</h1>
		</div>
	);

	const subtitle =
		report.planName?.startsWith("Plan starting ")
			? `Plan starting (${format(new Date(report.startDate + "T00:00:00"), "d MMMM ''yy")})`
			: report.planName;

	const isEmpty = report.totalSessions === 0;
	const planEnd = new Date(report.startDate + "T00:00:00");
	planEnd.setDate(planEnd.getDate() + report.numWeeks * 7);
	const isComplete = new Date() >= planEnd;
	const bestWeek = report.weeklyVolume.reduce((best, week) => week.volume > best.volume ? week : best, report.weeklyVolume[0] ?? { week: 1, volume: 0 });
	const missedSessions = Math.max(0, report.adherence.scheduled - report.adherence.completed);
	const planStart = new Date(report.startDate + "T00:00:00");
	const weekCounts = Array.from({ length: report.numWeeks }, () => 0);
	const weekdayCounts = Array.from({ length: 7 }, () => 0);
	for (const date of report.loggedDates) {
		const day = new Date(date + "T00:00:00");
		const week = Math.floor(differenceInCalendarDays(day, planStart) / 7);
		if (week >= 0 && week < weekCounts.length) weekCounts[week]++;
		weekdayCounts[(day.getDay() + 6) % 7]++;
	}
	const activeWeeks = weekCounts.filter(count => count > 0).length;
	const maxWeekdayCount = Math.max(...weekdayCounts, 0);
	const favoriteDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].filter((_, index) => maxWeekdayCount > 0 && weekdayCounts[index] === maxWeekdayCount);
	const averageSets = report.totalSessions ? (report.totalSets / report.totalSessions).toFixed(1) : "—";
	const scheduledDateSet = new Set(report.scheduledDates);
	const extraDays = report.loggedDates.filter(date => !scheduledDateSet.has(date)).length;
	const currentWeek = Math.min(report.numWeeks, Math.max(1, Math.ceil(report.elapsedDays / 7)));
	const daysRemaining = Math.max(0, report.numWeeks * 7 - report.elapsedDays);

	return (
		<div className="flex flex-col pb-32">
			<Header title={titleNode} subtitle={subtitle} />

			<main className="flex-1 px-4 sm:px-6 space-y-6 max-w-6xl mx-auto w-full">
				{isEmpty && (
					/* Empty state */
					<GlassCard className="p-10 text-center mt-4">
						<div className="w-14 h-14 rounded-2xl bg-brand-primary/10 flex items-center justify-center mx-auto mb-5">
							<Dumbbell className="w-7 h-7 text-brand-primary" />
						</div>
						<h2 className="text-lg font-black text-foreground tracking-tight mb-2">
							No sessions logged yet
						</h2>
						<p className="text-sm text-foreground/50 max-w-sm mx-auto mb-6 leading-relaxed">
							Log your first workout to start tracking exercise progress and training insights.
						</p>
						<Link
							href="/"
							className="inline-flex items-center px-8 py-4 bg-brand-primary text-black rounded-2xl font-black uppercase tracking-widest text-xs hover:scale-105 active:scale-95 transition-all shadow-[0_10px_20px_rgba(249,115,22,0.25)]">
							Go to Today
						</Link>
					</GlassCard>
				)}
					<>
						<div className="pt-2 flex flex-wrap items-end justify-between gap-3">
							<div><p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-primary">Your training story</p><h2 className="mt-2 text-2xl sm:text-3xl font-black tracking-tight text-foreground">Progress, in perspective.</h2><p className="mt-1 text-sm text-foreground/60">{format(planStart, "d MMM yyyy")} – {format(new Date(planEnd.getTime() - 1), "d MMM yyyy")} · {report.numWeeks} week plan</p></div>
							<span className="rounded-full border border-brand-primary/25 bg-brand-primary/10 px-3 py-1.5 text-xs font-bold text-brand-primary">{isComplete ? "Plan complete" : report.elapsedDays === 0 ? "Upcoming" : `Week ${currentWeek} of ${report.numWeeks} · ${daysRemaining} days left`}</span>
						</div>
						{/* Adherence hero + stat tiles */}
						<div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
							<GlassCard className="lg:col-span-5 p-6 md:p-7 relative overflow-hidden">
								<div className="absolute -top-8 -right-8 w-36 h-36 rounded-full bg-brand-primary/10 blur-2xl pointer-events-none" />
								<h2 className="text-sm font-black text-foreground uppercase tracking-widest mb-6">
									Plan Adherence
								</h2>
								<div className="flex items-center gap-6">
									<AdherenceRing
										percent={report.adherence.percent}
										completed={report.adherence.completed}
										scheduled={report.adherence.scheduled}
									/>
									<div className="space-y-4 min-w-0">
										<div>
											<p className="text-2xl font-black text-foreground tabular-nums leading-none">
												{report.adherence.completed}
												<span className="text-sm font-bold text-foreground/35">
													{" "}
													/ {report.adherence.scheduled}
												</span>
											</p>
											<p className="text-[10px] font-black text-foreground/40 uppercase tracking-widest mt-1.5">
												Scheduled days logged
											</p>
										</div>
										<div className="flex flex-wrap gap-2">
											<span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-brand-primary/10 border border-brand-primary/20">
												<Flame className="w-3.5 h-3.5 text-brand-primary" />
												<span className="text-[10px] font-black text-foreground/70 uppercase tracking-wide tabular-nums">
													{report.longestStreak}d longest streak
												</span>
											</span>
											<span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-foreground/5 border border-foreground/10">
												<CalendarRange className="w-3.5 h-3.5 text-foreground/50" />
												<span className="text-[10px] font-black text-foreground/70 uppercase tracking-wide tabular-nums">
													{report.sessionsPerWeek}/wk avg
												</span>
											</span>
										</div>
									</div>
								</div>
							</GlassCard>

							<div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-4">
								<StatTile
									icon={Activity}
									label="Sessions"
									value={String(report.totalSessions)}
								/>
								<StatTile
									icon={Dumbbell}
									label="Volume"
									value={(report.totalVolume / 1000).toFixed(1)}
									unit="t"
								/>
								<StatTile
									icon={Repeat2}
									label="Reps Lifted"
									value={fmtCompact(report.totalReps)}
								/>
								<StatTile
									icon={Timer}
									label="Avg Session"
									value={
										report.avgDurationMinutes !== null
											? String(report.avgDurationMinutes)
											: "—"
									}
									unit={report.avgDurationMinutes !== null ? "min" : undefined}
								/>
								<StatTile
									icon={Calendar}
									label="Weeks"
									value={String(report.numWeeks)}
								/>
								<StatTile
									icon={report.weightChange >= 0 ? TrendingUp : TrendingDown}
									label="Weight Change"
									value={report.bodyWeightSeries.length > 1 ? `${report.weightChange > 0 ? "+" : ""}${report.weightChange.toFixed(1)}` : "—"}
									unit={report.bodyWeightSeries.length > 1 ? "kg" : undefined}
									className="col-span-2 sm:col-span-1"
								>
									<div className="mt-auto pt-2">
										<MiniSparkline data={report.bodyWeightSeries} />
									</div>
								</StatTile>
							</div>
						</div>

						<section className="space-y-3">
							<div><h2 className="text-lg font-black text-foreground">Your training insights</h2><p className="text-sm text-foreground/55">A closer look at your progress so far</p></div>
							<div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
								<GlassCard className="p-5"><p className="text-xs font-bold text-foreground/55">Scheduled days not logged</p><p className="text-2xl font-black mt-2">{report.trainingDays.length ? missedSessions : "—"}</p><p className="text-xs text-foreground/50 mt-1">{report.trainingDays.length ? "Includes today if not logged yet" : "No training schedule found"}</p></GlassCard>
								<GlassCard className="p-5"><p className="text-xs font-bold text-foreground/55">Extra training days</p><p className="text-2xl font-black mt-2">{report.trainingDays.length ? extraDays : "—"}</p><p className="text-xs text-foreground/50 mt-1">{report.trainingDays.length ? "Logged outside scheduled days" : "No training schedule found"}</p></GlassCard>
								<GlassCard className="p-5"><p className="text-xs font-bold text-foreground/55">Highest volume week</p><p className="text-2xl font-black mt-2">{bestWeek.volume > 0 ? `Week ${bestWeek.week}` : "—"}</p><p className="text-xs text-foreground/50 mt-1">{bestWeek.volume > 0 ? `${(bestWeek.volume / 1000).toFixed(1)} tonnes lifted` : "No weighted sets logged"}</p></GlassCard>
							</div>
						</section>
						<div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
							<div className="lg:col-span-7"><PlanCalendar startDate={report.startDate} numWeeks={report.numWeeks} loggedDates={report.loggedDates} scheduledDates={report.scheduledDates} /></div>
							<GlassCard className="lg:col-span-5 p-5 sm:p-6">
								<div className="flex items-center gap-3"><div className="rounded-xl bg-brand-primary/10 p-2.5"><BarChart3 className="w-5 h-5 text-brand-primary" /></div><div><h2 className="font-black text-foreground">Your training rhythm</h2><p className="text-xs text-foreground/55 mt-1">Based on days with a workout log</p></div></div>
								<div className="mt-6 grid grid-cols-2 gap-3">
									<div className="rounded-2xl bg-foreground/[0.04] p-4"><Target className="w-4 h-4 text-brand-primary mb-3" /><p className="text-2xl font-black tabular-nums">{activeWeeks}<span className="text-sm text-foreground/40"> / {report.numWeeks}</span></p><p className="text-xs text-foreground/60 mt-1">Weeks with a workout</p></div>
									<div className="rounded-2xl bg-foreground/[0.04] p-4"><Layers3 className="w-4 h-4 text-brand-primary mb-3" /><p className="text-2xl font-black tabular-nums">{averageSets}</p><p className="text-xs text-foreground/60 mt-1">Sets per session</p></div>
								</div>
								<div className="mt-6"><div className="flex justify-between gap-2 items-baseline"><p className="text-sm font-bold">Days you train</p><p className="text-xs text-foreground/55">{favoriteDays.length ? `Most often: ${favoriteDays.join(", ")}` : "No workouts yet"}</p></div><div className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2">{["M", "T", "W", "T", "F", "S", "S"].map((day, index) => <div key={index} className="text-center"><div className="h-20 flex items-end justify-center"><div className="w-full max-w-8 rounded-t-lg bg-brand-primary/70" style={{ height: weekdayCounts[index] ? `${Math.max(15, weekdayCounts[index] / maxWeekdayCount * 100)}%` : "3px", opacity: weekdayCounts[index] ? 1 : 0.2 }} /></div><p className="text-xs font-bold text-foreground/60 mt-2">{day}</p><p className="text-xs text-foreground/50 tabular-nums">{weekdayCounts[index]}</p></div>)}</div><p className="text-xs text-foreground/45 mt-4">Number of workout days per weekday during this plan.</p></div>
							</GlassCard>
						</div>

						<ExerciseProgress exercises={report.exerciseProgress} />
						<WeeklyConsistency weeks={report.weeklyVolume} />
						{/* Training workload and muscle split */}
						<div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
							<WorkloadChart data={report.weeklyVolume} totalSessions={report.totalSessions} />
							<MuscleBreakdown groups={report.muscleSplit} unclassifiedCount={report.unclassifiedCount} />
						</div>
						<div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
							<BodyWeightTrend data={report.bodyWeightSeries} />
							<GlassCard className="p-5 sm:p-6"><h2 className="text-lg font-black">Session insights</h2><p className="text-sm text-foreground/55 mt-1">A closer look at your work</p><div className="grid grid-cols-2 gap-3 mt-5">{[["Total sets", String(report.totalSets)], ["Total reps", fmtCompact(report.totalReps)], ["Average duration", report.avgDurationMinutes === null ? "—" : `${report.avgDurationMinutes} min`], ["Longest duration", report.longestDurationMinutes === null ? "—" : `${report.longestDurationMinutes} min`]].map(([label,value]) => <div key={label} className="rounded-xl bg-foreground/[0.04] p-4"><p className="text-xs text-foreground/55">{label}</p><p className="text-xl font-black mt-1">{value}</p></div>)}</div><p className="text-xs text-foreground/50 mt-4">Durations recorded for {report.durationCount} of {report.totalSessions} sessions.</p><div className="mt-5"><p className="text-sm font-bold">Most frequently logged</p>{report.exerciseProgress.length ? <div className="mt-2 space-y-2">{report.exerciseProgress.slice(0,3).map(ex => <div key={ex.id} className="flex justify-between gap-2 text-sm"><span className="truncate text-foreground/75">{ex.name}</span><span className="shrink-0 text-foreground/50">{ex.sessions} sessions</span></div>)}</div> : <p className="text-sm text-foreground/50 mt-2">No exercises logged yet.</p>}</div></GlassCard>
						</div>
						{isComplete && <PlanRecap name={report.planName || "My training plan"} report={report} />}

						{/* Band 3: PRs + calendar */}
						<div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
							<section className="lg:col-span-12 space-y-4">
								<h2 className="text-sm font-black text-foreground uppercase tracking-widest ml-1">
									Heaviest lifts during this plan
								</h2>
								{report.topPRs.length > 0 ? (
									<div className="space-y-3">
										{report.topPRs.map((pr, idx) => (
											<GlassCard
												key={idx}
												className="p-4 md:p-4 flex items-center gap-4 group overflow-hidden relative">
												{idx === 0 && (
													<div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity pointer-events-none">
														<Trophy className="w-14 h-14 text-brand-primary" />
													</div>
												)}
												<div
													className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
														idx === 0
															? "bg-brand-primary text-black"
															: "bg-foreground/5 text-foreground/50"
													}`}>
													<span className="text-xs font-black tabular-nums">
														#{idx + 1}
													</span>
												</div>
												<div className="min-w-0 flex-1">
													<h4 className="text-sm font-bold text-foreground truncate">
														{pr.name}
													</h4>
													<p className="text-[10px] text-foreground/40 font-black uppercase tracking-widest">
														{idx === 0 ? "Heaviest lift" : `Rank ${idx + 1}`}
													</p>
												</div>
												<div className="text-right shrink-0">
													<span className="text-xl font-black text-foreground tabular-nums">
														{pr.weight}
													</span>
													<span className="text-[10px] font-bold text-foreground/40 ml-1 uppercase">
														kg
													</span>
												</div>
											</GlassCard>
										))}
									</div>
								) : (
									<GlassCard className="p-6 flex items-center gap-4">
										<Medal className="w-5 h-5 text-foreground/30 shrink-0" />
										<p className="text-xs text-foreground/40 leading-relaxed">
											No lifts recorded yet. Your heaviest sets will rank here.
										</p>
									</GlassCard>
								)}
							</section>

						</div>

						{/* Closing CTA */}
						<GlassCard className="p-8 text-center bg-gradient-to-br from-brand-primary/10 to-transparent border-brand-primary/20">
							<Trophy className="w-12 h-12 text-brand-primary mx-auto mb-4" />
							<h3 className="text-xl font-black text-foreground uppercase tracking-tight mb-2">
								{isComplete ? "Block Complete" : "Keep Going"}
							</h3>
							<p className="text-sm text-foreground/60 max-w-sm mx-auto mb-6 leading-relaxed">
								{isComplete ? `You reached the end of your ${report.numWeeks}-week training block. Review your progress and plan your next challenge.` : "Keep logging your workouts to see your progress build throughout the plan."}
							</p>
							<Link
								href={isComplete ? "/plan/designer" : `/plan/${planId}`}
								className="inline-flex items-center px-8 py-4 bg-brand-primary text-black rounded-2xl font-black uppercase tracking-widest text-xs hover:scale-105 active:scale-95 transition-all shadow-[0_10px_20px_rgba(249,115,22,0.3)]">
								{isComplete ? "Start New Plan" : "Back to Plan"}
							</Link>
						</GlassCard>
					</>
			</main>
		</div>
	);
}
