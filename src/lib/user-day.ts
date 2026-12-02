import "server-only";
import { cookies } from "next/headers";
import { toLocalDayString } from "@/lib/day-boundary";
import { dayInTimezone } from "@/lib/calendar-week";

/** Calendar day in the browser's timezone, when available. */
export async function getUserToday(): Promise<string> {
 try {
  const timezone = (await cookies()).get("fittrack_timezone")?.value;
  if (timezone && timezone.length <= 100) {
   return dayInTimezone(new Date(), timezone);
  }
 } catch {
  // Use the server day until the browser supplies its timezone.
 }
 return toLocalDayString(new Date());
}
