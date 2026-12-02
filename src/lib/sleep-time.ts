/** Sleep times are 15-minute clock values; the entry belongs to the wake-up day. */
export function isSleepTime(value: unknown): value is string {
 if (typeof value !== "string" || !/^([01]\d|2[0-3]):(00|15|30|45)$/.test(value)) return false;
 return true;
}
export function timeToMinutes(value: string): number {
 const [hours, minutes] = value.split(":").map(Number);
 return hours * 60 + minutes;
}
export function minutesToTime(minutes: number): string {
 const normalized = ((Math.round(minutes / 15) * 15) % 1440 + 1440) % 1440;
 return `${String(Math.floor(normalized / 60)).padStart(2,"0")}:${String(normalized % 60).padStart(2,"0")}`;
}
/** Same clock time means a full 24-hour interval, not zero hours. */
export function sleepHours(bedtime: string, wakeTime: string): number {
 const minutes = (timeToMinutes(wakeTime) - timeToMinutes(bedtime) + 1440) % 1440;
 return (minutes || 1440) / 60;
}

/** Position on the 8 PM–8 PM timeline, in minutes from its start. */
export function sleepTimelinePosition(time: string, handle: "bedtime" | "wake"): number {
 const position = (timeToMinutes(time) - 1200 + 1440) % 1440;
 return position === 0 && handle === "wake" ? 1440 : position;
}
export function sleepTimeAtTimelinePosition(position: number): string {
 return minutesToTime(position + 1200);
}
