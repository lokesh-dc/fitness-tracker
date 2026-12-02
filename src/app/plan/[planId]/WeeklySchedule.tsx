"use client";

import { useState, useSyncExternalStore } from "react";
import { addDays, format } from "date-fns";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Dumbbell, Layers3 } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { cn } from "@/lib/utils";
import { toLocalDayString } from "@/lib/day-boundary";
import type { WorkoutTemplate } from "@/types/workout";
import { calendarWeeksInPlan, mondayOf, planTemplateWeek, shiftDay } from "@/lib/calendar-week";

interface WeeklyScheduleProps {
 templates: WorkoutTemplate[];
 startDate: string;
 numWeeks: number;
 initialWeek: number;
}

const subscribeToLocalDay = (callback: () => void) => {
 const timer = window.setInterval(callback, 60_000);
 return () => window.clearInterval(timer);
};
const localDay = () => toLocalDayString(new Date());
const serverDay = () => "";

export function WeeklySchedule({ templates, startDate, numWeeks, initialWeek }: WeeklyScheduleProps) {
 const today = useSyncExternalStore(subscribeToLocalDay, localDay, serverDay);
 const calendarWeeks = calendarWeeksInPlan(startDate, numWeeks);
 const [week, setWeek] = useState(Math.min(calendarWeeks, Math.max(1, initialWeek)));
 const [expanded, setExpanded] = useState<string | null>(null);
 const endDate = shiftDay(startDate, numWeeks * 7 - 1);
 const weekStart = new Date(`${mondayOf(startDate)}T00:00:00`);
 weekStart.setDate(weekStart.getDate() + (week - 1) * 7);
 const weekEnd = addDays(weekStart, 6);
 const days = Array.from({ length: 7 }, (_, index) => {
  const date = addDays(weekStart, index);
  const day = date.getDay();
  const dateKey = format(date, "yyyy-MM-dd");
  const templateWeek = planTemplateWeek(startDate, dateKey);
  const specific = templates.find(template => template.weekNumber === templateWeek && template.dayOfWeek === day);
  const base = templates.find(template => (template.weekNumber === 1 || !template.weekNumber) && template.dayOfWeek === day);
  return { date, template: dateKey >= startDate && dateKey <= endDate ? specific ?? base : undefined, inherited: !specific && !!base && templateWeek !== 1 };
 }).filter((day): day is {date: Date; template: WorkoutTemplate; inherited: boolean} => !!day.template?.exercises?.length);
 const changeWeek = (next: number) => { setWeek(next); setExpanded(null); };

 return <section className="space-y-4" aria-labelledby="weekly-schedule-heading">
  <div className="flex flex-wrap justify-between items-end gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-primary">Your training</p><h2 id="weekly-schedule-heading" className="text-xl sm:text-2xl font-black mt-1">Weekly schedule</h2><p className="text-sm text-foreground/55 mt-1">Calendar weeks run Monday to Sunday; saved workout assignments follow the plan start date.</p></div></div>
  <GlassCard className="p-4 sm:p-5">
   <div className="flex flex-wrap items-center justify-between gap-3 border-b border-foreground/10 pb-4">
    <div><div className="flex items-center gap-2"><CalendarDays className="w-4 h-4 text-brand-primary"/><p className="font-black">Calendar week {week} <span className="font-medium text-foreground/45">/ {calendarWeeks}</span></p></div><p className="text-xs text-foreground/55 mt-1">{format(weekStart, "d MMM")} – {format(weekEnd, "d MMM yyyy")} · {days.length} training {days.length === 1 ? "day" : "days"}</p></div>
    <div className="flex items-center gap-1"><button type="button" aria-label="Previous week" disabled={week === 1} onClick={() => changeWeek(week - 1)} className="p-2 rounded-xl border border-foreground/10 hover:bg-foreground/5 disabled:opacity-30"><ChevronLeft className="w-4 h-4" /></button><label className="sr-only" htmlFor="schedule-week">Choose week</label><select id="schedule-week" value={week} onChange={event => changeWeek(Number(event.target.value))} className="mx-1 rounded-xl bg-background border border-foreground/10 px-2 py-2 text-sm font-bold">{Array.from({ length: calendarWeeks }, (_, i) => <option key={i + 1} value={i + 1}>Week {i + 1}</option>)}</select><button type="button" aria-label="Next week" disabled={week === calendarWeeks} onClick={() => changeWeek(week + 1)} className="p-2 rounded-xl border border-foreground/10 hover:bg-foreground/5 disabled:opacity-30"><ChevronRight className="w-4 h-4" /></button></div>
   </div>
   {days.length ? <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 mt-4">{days.map(({date,template,inherited}) => {
    const key = `${format(date,"yyyy-MM-dd")}-${template.id}`;
    const isExpanded = expanded === key;
    const sets = template.exercises.reduce((sum, exercise) => sum + (Number(exercise.targetSets) || 0), 0);
    return <div key={key} className={cn("rounded-2xl border overflow-hidden", isExpanded ? "border-brand-primary/40 bg-brand-primary/[0.04]" : "border-foreground/10 bg-foreground/[0.025]")}>
     <button type="button" aria-expanded={isExpanded} aria-controls={`exercises-${key}`} onClick={() => setExpanded(isExpanded ? null : key)} className="w-full p-4 flex items-center gap-3 text-left hover:bg-foreground/[0.03] transition-colors">
      <div className="flex flex-col items-center justify-center w-12 h-12 rounded-xl bg-brand-primary/10 text-brand-primary shrink-0"><span className="text-[10px] font-black uppercase">{format(date,"EEE")}</span><span className="text-lg leading-5 font-black">{format(date,"d")}</span></div>
      <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><p className="font-black text-sm truncate">{template.splitName || "Workout"}</p>{format(date,"yyyy-MM-dd") === today && <span className="text-[10px] font-bold text-brand-primary">TODAY</span>}</div><div className="flex flex-wrap items-center gap-x-3 text-xs text-foreground/55 mt-1"><span className="inline-flex items-center gap-1"><Dumbbell className="w-3 h-3"/>{template.exercises.length} exercises</span><span className="inline-flex items-center gap-1"><Layers3 className="w-3 h-3"/>{sets} planned sets</span></div>{inherited && <p className="text-[11px] text-foreground/45 mt-1">Using week 1 template</p>}</div><ChevronDown className={cn("w-4 h-4 text-foreground/50 shrink-0 transition-transform",isExpanded && "rotate-180")} />
     </button>
     {isExpanded && <div id={`exercises-${key}`} className="px-4 pb-3 border-t border-foreground/10"><ul>{template.exercises.map((exercise,index) => <li key={`${exercise.exerciseId || exercise.name}-${index}`} className="flex items-start justify-between gap-3 py-3 border-b border-foreground/5 last:border-0"><div><p className="text-sm font-bold">{exercise.name}</p>{exercise.restDuration ? <p className="text-xs text-foreground/45 mt-1">{exercise.restDuration}s rest</p> : null}</div><p className="text-xs font-bold text-foreground/60 text-right shrink-0">{exercise.targetSets} sets × {exercise.targetReps} {exercise.unit || "reps"}</p></li>)}</ul></div>}
    </div>;
   })}</div> : <div className="py-10 text-center"><Dumbbell className="w-6 h-6 text-foreground/30 mx-auto"/><p className="text-sm font-bold mt-3">No workouts scheduled this week</p><p className="text-xs text-foreground/50 mt-1">You can update the schedule in the plan editor.</p></div>}
  </GlassCard>
 </section>;
}
