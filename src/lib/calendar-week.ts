/** Shared Monday-to-Sunday calendar helpers for canonical YYYY-MM-DD day keys. */
const DAY_MS = 86_400_000;
export const WEEK_STARTS_ON = 1 as const;
/** Stored day numbers follow JavaScript: Sunday=0, Monday=1. */
export const MONDAY_FIRST_DAYS = [1, 2, 3, 4, 5, 6, 0] as const;
export const mondayFirstDayOrder = (a: number, b: number) => ((a + 6) % 7) - ((b + 6) % 7);
export function shiftDay(day: string, days: number): string {
 return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}
export function mondayOf(day: string): string {
 const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
 return shiftDay(day, -((weekday + 6) % 7));
}
export function daysBetween(start: string, end: string): number {
 return (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / DAY_MS;
}
export function calendarWeekIndex(start: string, day: string): number {
 return Math.floor(daysBetween(mondayOf(start), day) / 7);
}
export function calendarWeeksInPlan(start: string, numWeeks: number): number {
 return calendarWeekIndex(start, shiftDay(start, numWeeks * 7 - 1)) + 1;
}
/** Stored workout template weeks remain anchored to the plan's original start date. */
export function planTemplateWeek(start: string, day: string): number {
 return Math.floor(daysBetween(start, day) / 7) + 1;
}

/** Convert an instant to a date key in a supplied IANA timezone. */
export function dayInTimezone(instant: Date, timezone: string): string {
 const parts = new Intl.DateTimeFormat("en-US", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(instant);
 const part = (type: string) => parts.find(item => item.type === type)?.value;
 const year = part("year"), month = part("month"), day = part("day");
 if (!year || !month || !day) throw new Error("Unable to resolve calendar day");
 return `${year}-${month}-${day}`;
}
