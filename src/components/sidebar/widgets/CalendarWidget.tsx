"use client";

import { useId, useState, useTransition } from "react";
import Link from "next/link";
import { CalendarDays, Check, ChevronLeft, ChevronRight, Minus } from "lucide-react";
import { getWorkoutCalendar } from "@/app/actions/workout-calendar";
import { GlassCard } from "@/components/ui/GlassCard";
import { cn } from "@/lib/utils";
import {
  leadingWorkoutMonthDays,
  shiftWorkoutMonth,
  workoutMonthDays,
  type WorkoutCalendarMonth,
  type WorkoutCalendarStatus,
} from "@/lib/workout-calendar";

const monthLabel = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const dayLabel = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const headings = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const statusStyles = {
  logged: { label: "Logged", cell: "border-emerald-500/30 bg-emerald-500/15", icon: "text-emerald-600 dark:text-emerald-400" },
  skipped: { label: "Skipped", cell: "border-rose-500/30 bg-rose-500/15", icon: "text-rose-600 dark:text-rose-400" },
  scheduled: { label: "Scheduled", cell: "border-brand-primary/25 bg-brand-primary/5", icon: "text-brand-primary" },
};

export function CalendarWidget({
  initialCalendar,
  initialToday,
}: {
  initialCalendar: WorkoutCalendarMonth | null;
  initialToday: string;
}) {
  const titleId = useId();
  const [browsedMonth, setBrowsedMonth] = useState<WorkoutCalendarMonth | null>(null);
  const [error, setError] = useState(false);
  const [loading, startLoading] = useTransition();

  const data = browsedMonth ?? initialCalendar;
  const today = data?.today ?? initialToday;
  const month = data?.month ?? today.slice(0, 7);
  const displayedMonth = monthLabel.format(new Date(`${month}-01T00:00:00Z`));

  function showMonth(target: string) {
    setError(false);
    if (target === initialCalendar?.month) {
      setBrowsedMonth(null);
      return;
    }
    startLoading(async () => {
      try {
        setBrowsedMonth(await getWorkoutCalendar(target));
      } catch {
        setError(true);
      }
    });
  }

  return (
    <section aria-labelledby={titleId}>
      <GlassCard className="space-y-3 p-4">
        <div className="flex items-center gap-2">
          <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-brand-primary" />
          <h2 id={titleId} className="text-sm font-bold text-foreground">Workout calendar</h2>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-foreground/10 pt-2">
          <button
            type="button"
            onClick={() => showMonth(shiftWorkoutMonth(month, -1))}
            disabled={loading}
            aria-label="Previous month"
            className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-foreground/10 disabled:opacity-35">
            <ChevronLeft aria-hidden="true" className="size-4" />
          </button>
          <span aria-live="polite" className="text-center text-sm font-semibold tabular-nums">{displayedMonth}</span>
          <button
            type="button"
            onClick={() => showMonth(shiftWorkoutMonth(month, 1))}
            disabled={loading || month >= today.slice(0, 7)}
            aria-label="Next month"
            className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-foreground/10 disabled:opacity-35">
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        </div>

        {loading && <p role="status" className="sr-only">Loading calendar</p>}
        {(error || (!data && !loading)) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-foreground/5 px-3 py-2 text-xs">
            <p role="alert">Couldn’t load the calendar.</p>
            {!data && <button type="button" onClick={() => showMonth(month)} className="font-semibold text-brand-primary">Try again</button>}
          </div>
        )}

        {data && (
          <>
            <div aria-busy={loading} className={cn("grid grid-cols-7 gap-1 text-center", loading && "opacity-50")}>
              {headings.map((day) => (
                <span key={day} className="pb-1 text-[10px] font-semibold text-foreground/55">{day}</span>
              ))}
              {Array.from({ length: leadingWorkoutMonthDays(month) }, (_, index) => (
                <span key={`blank-${index}`} aria-hidden="true" />
              ))}
              {workoutMonthDays(month).map((day) => {
                const status = data.days[day];
                const style = status ? statusStyles[status] : undefined;
                const date = new Date(`${day}T00:00:00Z`);
                const label = `${dayLabel.format(date)} · ${style?.label ?? "No workout"}`;
                const className = cn(
                  "flex min-h-8 flex-col items-center justify-center gap-0.5 rounded-lg border text-xs font-semibold tabular-nums leading-none",
                  style?.cell ?? "border-transparent bg-foreground/[0.03] text-foreground/65",
                  day === today && "ring-1 ring-brand-primary",
                );
                const cell = (
                  <>
                    <span>{date.getUTCDate()}</span>
                    {status && <CalendarMarker status={status} />}
                  </>
                );

                return day <= today ? (
                  <Link
                    key={day}
                    href={`/workouts?date=${day}`}
                    prefetch={false}
                    aria-current={day === today ? "date" : undefined}
                    aria-label={label}
                    title={label}
                    className={cn(className, "hover:border-brand-primary/60 focus-visible:outline-brand-primary")}>
                    {cell}
                  </Link>
                ) : (
                  <span key={day} title={label} className={className}>
                    <span aria-hidden="true" className="contents">{cell}</span>
                    <span className="sr-only">{label}</span>
                  </span>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-2 border-t border-foreground/10 pt-3 text-[11px] font-medium text-foreground/70">
              {(["logged", "skipped", "scheduled"] as const).map((status) => (
                <span key={status} className="inline-flex items-center gap-1.5">
                  <CalendarMarker status={status} />
                  {statusStyles[status].label}
                </span>
              ))}
            </div>
          </>
        )}
      </GlassCard>
    </section>
  );
}

function CalendarMarker({ status }: { status: WorkoutCalendarStatus }) {
  const className = statusStyles[status].icon;
  if (status === "logged") return <Check aria-hidden="true" className={cn("size-2.5", className)} />;
  if (status === "skipped") return <Minus aria-hidden="true" className={cn("size-2.5", className)} />;
  return <span aria-hidden="true" className={cn("my-[3px] mx-[3px] size-1 rounded-full bg-current", className)} />;
}
