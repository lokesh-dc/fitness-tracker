"use client";

import { useState } from "react";
import { addDays, addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isBefore, isSameDay, startOfDay, startOfMonth, startOfWeek } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { GlassCard } from "@/components/ui/GlassCard";

interface PlanCalendarProps {
 startDate: string;
 numWeeks: number;
 loggedDates: string[];
 scheduledDates: string[];
}

export function PlanCalendar({ startDate, numWeeks, loggedDates, scheduledDates }: PlanCalendarProps) {
 const start = new Date(startDate + "T00:00:00");
 const end = addDays(start, numWeeks * 7 - 1);
 const today = startOfDay(new Date());
 const initial = today < start ? start : today > end ? end : today;
 const [month, setMonth] = useState(() => startOfMonth(initial));
 const days = eachDayOfInterval({ start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }), end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }) });
 const logged = new Set(loggedDates);
 const scheduledSet = new Set(scheduledDates);
 const canPrev = month > startOfMonth(start);
 const canNext = month < startOfMonth(end);

 return (
  <GlassCard className="p-5 sm:p-6">
   <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
    <div><h2 className="text-base font-black text-foreground">Training calendar</h2><p className="text-xs text-foreground/60 mt-1">Your plan, one day at a time</p></div>
    <div className="flex items-center gap-1">
     <button type="button" onClick={() => setMonth(addMonths(month, -1))} disabled={!canPrev} aria-label="Previous month" className="p-2 rounded-lg hover:bg-foreground/10 disabled:opacity-25"><ChevronLeft className="w-4 h-4" /></button>
     <span className="text-sm font-bold min-w-28 text-center" aria-live="polite">{format(month, "MMMM yyyy")}</span>
     <button type="button" onClick={() => setMonth(addMonths(month, 1))} disabled={!canNext} aria-label="Next month" className="p-2 rounded-lg hover:bg-foreground/10 disabled:opacity-25"><ChevronRight className="w-4 h-4" /></button>
    </div>
   </div>
   <div className="grid grid-cols-7 gap-1.5 sm:gap-2 mb-2">
    {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(day => <div key={day} className="text-center text-[11px] font-bold text-foreground/60 py-1">{day}</div>)}
   </div>
   <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
    {days.map(date => {
     const inMonth = date.getMonth() === month.getMonth();
     const inPlan = date >= start && date <= end;
     const hasLog = inPlan && logged.has(format(date, "yyyy-MM-dd"));
     const scheduled = scheduledSet.has(format(date, "yyyy-MM-dd"));
     const missed = inPlan && !hasLog && scheduled && isBefore(date, today);
     const upcoming = inPlan && !hasLog && scheduled && !isBefore(date, today);
     const status = hasLog ? "Logged" : missed ? "Missed" : upcoming ? "Scheduled" : "Rest";
     return <div key={date.toISOString()} aria-label={`${format(date, "EEEE, d MMMM yyyy")}: ${inPlan && inMonth ? status : "Outside plan"}`} title={`${format(date, "d MMM")}: ${inPlan && inMonth ? status : "Outside plan"}`} className={cn("aspect-square rounded-xl flex flex-col items-center justify-center border text-sm font-bold relative", (!inPlan || !inMonth) && "opacity-20 border-transparent", inPlan && inMonth && !hasLog && !missed && !upcoming && "bg-foreground/[0.03] border-foreground/10 text-foreground/60", inMonth && hasLog && "bg-emerald-500/20 border-emerald-500/50 text-emerald-600 dark:text-emerald-300", inMonth && missed && "bg-rose-500/10 border-rose-500/40 text-rose-600 dark:text-rose-300", inMonth && upcoming && "bg-brand-primary/10 border-brand-primary/40 text-foreground", isSameDay(date, today) && inPlan && inMonth && "ring-2 ring-brand-primary ring-offset-2 ring-offset-background")}>{format(date, "d")}<span className="sr-only">{status}</span>{inPlan && inMonth && (hasLog || missed || upcoming) && <span aria-hidden="true" className="text-[9px] leading-none mt-1">{hasLog ? "✓" : missed ? "–" : "•"}</span>}</div>;
    })}
   </div>
   <div className="flex flex-wrap gap-x-4 gap-y-2 mt-5 text-xs font-medium text-foreground/70">
    {[ ["bg-emerald-500", "Logged"], ["bg-rose-500", "Missed"], ["bg-brand-primary", "Scheduled"], ["bg-foreground/30", "Rest"] ].map(([color, label]) => <span key={label} className="flex items-center gap-1.5"><span className={cn("w-2.5 h-2.5 rounded-sm", color)} />{label}</span>)}
   </div>
   <p className="text-xs text-foreground/50 mt-3">Missed means a scheduled day before today without a log.</p>
  </GlassCard>
 );
}
