import { daysBetween, mondayOf, planTemplateWeek, shiftDay } from "@/lib/calendar-week";
import { toUTCDayString } from "@/lib/day-boundary";

export type WorkoutCalendarStatus = "logged" | "skipped" | "scheduled";

export interface WorkoutCalendarMonth {
  month: string;
  today: string;
  days: Partial<Record<string, WorkoutCalendarStatus>>;
}

type CalendarExercise = {
  isSkipped?: boolean;
  isDone?: boolean;
  sets?: { reps?: number | string; completed?: boolean }[];
};

export type CalendarWorkoutLog = { date: Date | string; exercises?: CalendarExercise[] };
export type CalendarPlan = { id: string; startDate: string; numWeeks: number };
export type CalendarTemplate = {
  planId: string;
  dayOfWeek: number;
  weekNumber?: number;
  exercises?: unknown[];
};

export function shiftWorkoutMonth(month: string, offset: number): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return toUTCDayString(date).slice(0, 7);
}

export function workoutMonthDays(month: string): string[] {
  const start = `${month}-01`;
  const end = `${shiftWorkoutMonth(month, 1)}-01`;
  return Array.from({ length: daysBetween(start, end) }, (_, index) => shiftDay(start, index));
}

export function leadingWorkoutMonthDays(month: string): number {
  const start = `${month}-01`;
  return daysBetween(mondayOf(start), start);
}

export function buildWorkoutCalendar(
  month: string,
  today: string,
  logs: CalendarWorkoutLog[],
  plans: CalendarPlan[],
  templates: CalendarTemplate[],
  customDates: string[],
): WorkoutCalendarMonth {
  const logged = new Set<string>();
  const explicitlySkipped = new Set<string>();
  for (const { date, exercises } of logs) {
    const day = toUTCDayString(date);
    if (!exercises?.length) continue;
    const hasLoggedSet = exercises.some((exercise) =>
      !exercise.isSkipped && exercise.sets?.some((set) =>
        Number(set.reps) > 0 &&
        (set.completed === true || (set.completed !== false && exercise.isDone !== false)),
      ),
    );
    if (hasLoggedSet) logged.add(day);
    else if (exercises.every((exercise) => exercise.isSkipped)) explicitlySkipped.add(day);
  }

  const orderedPlans = [...plans].sort((a, b) => b.startDate.localeCompare(a.startDate));
  const templatesByDay = new Map(
    templates.map((template) => [
      `${template.planId}:${template.weekNumber || 1}:${template.dayOfWeek}`,
      Boolean(template.exercises?.length),
    ]),
  );
  const customWorkouts = new Set(customDates);
  const days: WorkoutCalendarMonth["days"] = {};

  for (const day of workoutMonthDays(month)) {
    if (logged.has(day)) {
      days[day] = "logged";
      continue;
    }
    if (explicitlySkipped.has(day)) {
      days[day] = "skipped";
      continue;
    }

    const plan = orderedPlans.find((candidate) => candidate.startDate <= day);
    let scheduled = customWorkouts.has(day);
    if (plan && !scheduled) {
      const week = planTemplateWeek(plan.startDate, day);
      const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
      if (week <= plan.numWeeks) {
        scheduled = templatesByDay.get(`${plan.id}:${week}:${weekday}`)
          ?? templatesByDay.get(`${plan.id}:1:${weekday}`)
          ?? false;
      }
    }
    if (scheduled) days[day] = day < today ? "skipped" : "scheduled";
  }

  return { month, today, days };
}
