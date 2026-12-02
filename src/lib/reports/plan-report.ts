import { calendarWeekIndex, calendarWeeksInPlan, mondayOf, shiftDay, planTemplateWeek } from "../calendar-week";
/** Pure calculations for a plan report. Dates are calendar-day strings in UTC. */
export type ReportSet = { weight?: number | string; reps?: number | string; completed?: boolean };
export type ReportExercise = { exerciseId?: string; name?: string; isSkipped?: boolean; sets?: ReportSet[] };
export type ReportLog = { date: Date | string; bodyWeight?: number; exercises?: ReportExercise[]; durationSeconds?: number; startedAt?: Date | string; completedAt?: Date | string };
export type ReportTemplate = { weekNumber?: number; dayOfWeek: number; exercises?: unknown[] };
export type ReportDefinition = { id: string; name: string; muscleGroup?: string };
const DAY = 86400000;
const dateKey = (date: Date | string) => new Date(date).toISOString().slice(0, 10);
const dayDate = (day: string) => new Date(`${day}T00:00:00Z`);
const dateOffset = (day: string, days: number) => dateKey(new Date(dayDate(day).getTime() + days * DAY));

export function buildPlanReportData(startDate: string, numWeeks: number, allLogs: ReportLog[], templates: ReportTemplate[], definitions: ReportDefinition[], today: string) {
 const totalDays = numWeeks * 7;
 const endDate = dateOffset(startDate, totalDays - 1);
 const cutoff = today < endDate ? today : endDate;
 const logs = allLogs.filter(log => { const day = dateKey(log.date); return day >= startDate && day <= endDate && day <= today; }).sort((a,b) => dateKey(a.date).localeCompare(dateKey(b.date)));
 const validSets = (ex: ReportExercise) => (ex.sets || []).filter(set => set.completed !== false && Number(set.reps) > 0);
 const workoutLogs = logs.filter(log => (log.exercises || []).some(ex => !ex.isSkipped && validSets(ex).length > 0));
 const loggedDates = Array.from(new Set(workoutLogs.map(log => dateKey(log.date)))).sort();
 const logged = new Set(loggedDates);
 const templatesForDay = (week: number, day: number) => templates.find(t => t.dayOfWeek === day && t.weekNumber === week) ?? templates.find(t => t.dayOfWeek === day && (t.weekNumber === 1 || !t.weekNumber));
 const scheduledDates: string[] = [];
 const weekly = Array.from({length: calendarWeeksInPlan(startDate, numWeeks)}, (_, i) => ({week:i+1, volume:0, sets:0, scheduled:0, completed:0, logged:0, elapsed:false, complete:false, inProgress: today >= shiftDay(mondayOf(startDate), i * 7) && today <= shiftDay(mondayOf(startDate), i * 7 + 6)}));
 for (let i = 0; i < totalDays; i++) {
  const date = dateOffset(startDate, i);
  const week = calendarWeekIndex(startDate, date);
  const item = weekly[week];
  const template = templatesForDay(planTemplateWeek(startDate, date), dayDate(date).getUTCDay());
  if (template?.exercises?.length) scheduledDates.push(date);
  if (date <= cutoff && date >= startDate) {
   item.elapsed = true;
   if (template?.exercises?.length) { item.scheduled++; if (logged.has(date)) item.completed++; }
   if (logged.has(date)) item.logged++;
  }
  if (date === shiftDay(mondayOf(date), 6) && mondayOf(date) >= startDate && date <= cutoff) item.complete = true;
 }
 const byId = new Map(definitions.map(def => [def.id, def]));
 const byName = new Map(definitions.map(def => [def.name.trim().toLowerCase(), def]));
 const muscleMap = new Map<string, {muscleGroup:string; sets:number; totalVolume:number; days:Set<string>}>();
 const unclassified = new Set<string>();
 const exerciseMap = new Map<string, {id:string; name:string; sessions:number; points:{date:string; weight:number; reps:number}[]}>();
 let totalVolume = 0, totalSets = 0, totalReps = 0;
 const durations: number[] = [];
 for (const log of workoutLogs) {
  const date = dateKey(log.date);
  const week = calendarWeekIndex(startDate, date);
  const exercisesInSession = new Set<string>();
  for (const ex of log.exercises || []) {
   if (ex.isSkipped) continue;
   const sets = validSets(ex);
   if (!sets.length) continue;
   const name = ex.name?.trim() || "Unnamed exercise";
   const key = ex.exerciseId || name.toLowerCase();
   const def = (ex.exerciseId && byId.get(ex.exerciseId)) || byName.get(name.toLowerCase());
   if (!def?.muscleGroup) unclassified.add(key);
   const group = def?.muscleGroup;
   let muscle = group ? muscleMap.get(group) : undefined;
   if (group && !muscle) { muscle = {muscleGroup:group, sets:0,totalVolume:0,days:new Set()}; muscleMap.set(group,muscle); }
   let exercise = exerciseMap.get(key);
   if (!exercise) { exercise = {id:key,name,sessions:0,points:[]}; exerciseMap.set(key,exercise); }
   if (!exercisesInSession.has(key)) { exercise.sessions++; exercisesInSession.add(key); }
   let best: {date:string; weight:number; reps:number} | undefined;
   for (const set of sets) {
    const weight = Math.max(0, Number(set.weight) || 0), reps = Math.max(0, Number(set.reps) || 0), volume = weight * reps;
    totalVolume += volume; totalSets++; totalReps += reps;
    if (weekly[week]) { weekly[week].volume += volume; weekly[week].sets++; }
    if (muscle) { muscle.sets++; muscle.totalVolume += volume; muscle.days.add(date); }
    if (weight > 0 && (!best || weight > best.weight || (weight === best.weight && reps > best.reps))) best = {date,weight,reps};
   }
   if (best) {
    const prior = exercise.points.find(point => point.date === date);
    if (!prior) exercise.points.push(best);
    else if (best.weight > prior.weight || (best.weight === prior.weight && best.reps > prior.reps)) Object.assign(prior,best);
   }
  }
  let duration = Number(log.durationSeconds) || 0;
  if (!duration && log.startedAt && log.completedAt) duration = (new Date(log.completedAt).getTime() - new Date(log.startedAt).getTime()) / 1000;
  if (duration > 0 && Number.isFinite(duration)) durations.push(duration);
 }
 const bodyWeightSeries = logs.filter(log => Number(log.bodyWeight) > 0).map(log => ({date:dateKey(log.date),bodyWeight:Number(log.bodyWeight)}));
 let longestStreak=0, streak=0, previous="";
 for (const date of loggedDates) { streak = previous && dateOffset(previous,1) === date ? streak+1 : 1; longestStreak = Math.max(longestStreak,streak); previous=date; }
 const completed = weekly.reduce((sum,w)=>sum+w.completed,0), scheduled = weekly.reduce((sum,w)=>sum+w.scheduled,0);
 const elapsedDays = Math.max(0, Math.min(totalDays, Math.floor((dayDate(today).getTime() - dayDate(startDate).getTime()) / DAY) + 1));
 const exerciseProgress = Array.from(exerciseMap.values()).sort((a,b)=>b.sessions-a.sessions || a.name.localeCompare(b.name));
 const muscleSplit = Array.from(muscleMap.values()).map(m => ({muscleGroup:m.muscleGroup,sets:m.sets,totalVolume:Math.round(m.totalVolume),days:m.days.size})).sort((a,b)=>b.sets-a.sets);
 return { totalSessions:workoutLogs.length,totalVolume,totalSets,totalReps,avgDurationMinutes:durations.length ? Math.round(durations.reduce((a,b)=>a+b,0)/durations.length/60) : null,longestDurationMinutes:durations.length ? Math.round(Math.max(...durations)/60):null,durationCount:durations.length,sessionsPerWeek:elapsedDays ? Number((workoutLogs.length/(elapsedDays/7)).toFixed(1)):0,longestStreak,adherence:{completed,scheduled,percent:scheduled ? Math.round(completed/scheduled*100):0},weeklyVolume:weekly,exerciseProgress,topPRs:exerciseProgress.flatMap(ex=> {const best=ex.points.reduce<typeof ex.points[number] | null>((a,b)=>!a || b.weight>a.weight ? b:a,null); return best ? [{name:ex.name,weight:best.weight}] : []}).sort((a,b)=>b.weight-a.weight).slice(0,5),bodyWeightSeries,weightChange:bodyWeightSeries.length>1 ? bodyWeightSeries[bodyWeightSeries.length-1].bodyWeight-bodyWeightSeries[0].bodyWeight : 0,loggedDates,scheduledDates,trainingDays:Array.from(new Set(templates.filter(t=>t.exercises?.length).map(t=>t.dayOfWeek))),muscleSplit,unclassifiedCount:unclassified.size,elapsedDays };
}
