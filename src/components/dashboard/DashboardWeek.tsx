import Link from "next/link";
import { CalendarDays, Check, ChevronRight, Flame, Minus } from "lucide-react";
import { mondayOf, shiftDay } from "@/lib/calendar-week";
import { cn } from "@/lib/utils";
import type { WorkoutCalendarMonth, WorkoutCalendarStatus } from "@/lib/workout-calendar";
import { CalendarWidget } from "@/components/sidebar/widgets/CalendarWidget";

const weekday = new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" });
const weekdayLong = new Intl.DateTimeFormat("en", { weekday: "long", timeZone: "UTC" });
const rangeDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const statusLabels = {
	logged: "Logged",
	skipped: "Skipped",
	scheduled: "Scheduled",
	rest: "No workout",
	unknown: "Status unavailable",
};
const statusStyles = {
	logged: "border-orange-600/25 bg-orange-500/15 text-orange-800 dark:border-orange-300/25 dark:bg-orange-400/15 dark:text-orange-200",
	skipped: "border-rose-600/30 text-rose-700 dark:border-rose-300/25 dark:text-rose-300",
	scheduled: "border-dashed border-orange-700/40 text-orange-800 dark:border-orange-300/40 dark:text-orange-200",
	rest: "border-transparent bg-foreground/5 text-foreground/65",
	unknown: "border-dashed border-foreground/25 text-foreground/65",
};

interface DashboardWeekProps {
	today: string;
	calendar: WorkoutCalendarMonth | null;
	adjacentCalendar: WorkoutCalendarMonth | null;
	streak: number;
}

export function DashboardWeek({ today, calendar, adjacentCalendar, streak }: DashboardWeekProps) {
	const weekStart = mondayOf(today);
	const days = Array.from({ length: 7 }, (_, index) => {
		const key = shiftDay(weekStart, index);
		const month = key.slice(0, 7);
		const source = month === calendar?.month ? calendar : month === adjacentCalendar?.month ? adjacentCalendar : null;
		const status: WorkoutCalendarStatus | "rest" | "unknown" = source ? source.days[key] ?? "rest" : "unknown";
		return { key, date: new Date(`${key}T00:00:00Z`), status };
	});
	const logged = days.filter(({ status }) => status === "logged").length;
	const scheduled = days.filter(({ status }) => status === "scheduled").length;
	const completeWeek = days.every(({ status }) => status !== "unknown");

	return (
		<section aria-labelledby="dashboard-week-title" className="space-y-2.5 lg:hidden">
			<div className="flex items-baseline justify-between gap-2 px-1">
				<h2 id="dashboard-week-title" className="font-display text-xl font-bold tracking-tight">This week</h2>
				<span className="text-xs font-medium tabular-nums text-foreground/70">{rangeDate.formatRange(days[0].date, days[6].date)}</span>
			</div>
			<div className="rounded-[1.35rem] border border-foreground/10 bg-gradient-to-b from-foreground/[0.045] to-foreground/[0.02] px-3.5 pt-3 sm:px-4">
				<div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
					{completeWeek ? (
						<p className="flex flex-wrap items-baseline gap-x-1.5 text-xs text-foreground/75">
							<strong className="font-display text-2xl font-bold leading-none tracking-tight text-foreground">{logged}</strong>
							<span>{logged === 1 ? "workout" : "workouts"} logged</span>
							{scheduled > 0 && <span>· {scheduled} scheduled</span>}
						</p>
					) : (
						<p className="text-xs text-foreground/75">Some workout days are unavailable</p>
					)}
					{streak > 0 && (
						<span className="inline-flex items-center gap-1 rounded-full bg-orange-500/10 px-2 py-1 text-xs font-semibold text-orange-800 dark:text-orange-200">
							<Flame aria-hidden="true" className="size-3.5" />
							{`${streak}-day streak`}
						</span>
					)}
				</div>
				<div className="mt-2.5 grid grid-cols-7 gap-1">
					{days.map(({ key, date, status }) => {
						const current = key === today;
						const className = cn(
							"group/day flex min-h-13 min-w-0 flex-col items-center justify-center gap-1 rounded-lg text-[10px] font-semibold text-foreground/70",
							current && "text-orange-800 dark:text-orange-200",
						);
						const label = `${weekdayLong.format(date)} ${date.getUTCDate()} · ${statusLabels[status]}`;
						const content = (
							<>
								<span aria-hidden="true">{weekday.format(date)}</span>
								<span aria-hidden="true" className={cn(
									"grid size-7 place-items-center rounded-full border text-xs font-bold tabular-nums transition-colors",
									statusStyles[status],
									current && "ring-1 ring-orange-500 ring-offset-2 ring-offset-background",
									key <= today && "group-hover/day:border-orange-500/70",
								)}>
									{status === "logged" ? <Check className="size-3.5" /> : status === "skipped" ? <Minus className="size-3.5" /> : date.getUTCDate()}
								</span>
							</>
						);
						return key <= today ? (
							<Link key={key} href={`/workouts?date=${key}`} prefetch={false} aria-label={label} aria-current={current ? "date" : undefined} className={className}>
								{content}
							</Link>
						) : (
							<span key={key} className={className}>
								{content}
								<span className="sr-only">{label}</span>
							</span>
						);
					})}
				</div>
				<details className="group/calendar mt-2 border-t border-foreground/10 pb-0.5">
					<summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-lg text-xs font-semibold text-foreground/85 [&::-webkit-details-marker]:hidden">
						<span className="flex items-center gap-2">
							<CalendarDays aria-hidden="true" className="size-4 text-orange-800 dark:text-orange-200" />
							Workout calendar
						</span>
						<ChevronRight aria-hidden="true" className="size-4 transition-transform group-open/calendar:rotate-90" />
					</summary>
					<div className="pb-3"><CalendarWidget initialCalendar={calendar} initialToday={today} embedded /></div>
				</details>
			</div>
		</section>
	);
}
