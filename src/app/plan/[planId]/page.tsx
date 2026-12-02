import Link from "next/link";
import { redirect } from "next/navigation";
import { addDays, differenceInCalendarDays, format, startOfDay } from "date-fns";
import { ArrowRight, CalendarDays, ChevronLeft, CircleCheck, Clock3, FileBarChart2 } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { getPlanDetails } from "@/app/actions/plan";
import { WeeklySchedule } from "./WeeklySchedule";
import { PlanActionButtons } from "./PlanActionButtons";
import { Header } from "@/components/Header";
import { calendarWeekIndex, calendarWeeksInPlan } from "@/lib/calendar-week";
import { toLocalDayString } from "@/lib/day-boundary";
import { getUserToday } from "@/lib/user-day";

export default async function PlanDetailPage({ params }: {params: Promise<{planId:string}>}) {
 const { planId } = await params;
 const data = await getPlanDetails(planId);
 if (!data) redirect("/plan");
 const { plan, templates } = data;
 const start = new Date(`${plan.startDate}T00:00:00`);
 const end = addDays(start, plan.numWeeks * 7 - 1);
 const today = startOfDay(new Date(`${await getUserToday()}T00:00:00`));
 const daysSinceStart = differenceInCalendarDays(today, start);
 const isDeleted = plan.status === "deleted";
 const isDraft = plan.status === "draft";
 const isCompleted = plan.status === "completed" || (today > end && !isDeleted && !isDraft);
 const isUpcoming = !isCompleted && !isDeleted && !isDraft && daysSinceStart < 0;
 const isActive = !isDeleted && !isDraft && !isCompleted && !isUpcoming;
 const currentWeek = Math.min(plan.numWeeks, Math.max(1, Math.floor(daysSinceStart / 7) + 1));
 const elapsedDays = Math.max(0, Math.min(plan.numWeeks * 7, daysSinceStart + 1));
 const remaining = Math.max(0, plan.numWeeks * 7 - elapsedDays);
 const progress = Math.round(elapsedDays / (plan.numWeeks * 7) * 100);
 const name = plan.name?.startsWith("Plan starting ") ? `Plan starting ${format(start, "d MMM yyyy")}` : plan.name || "Training plan";
 const status = isDeleted ? "Deleted" : isDraft ? "Draft" : isCompleted ? "Completed" : isUpcoming ? "Upcoming" : "Active";
 const subtitle = `${plan.numWeeks}-week training plan`;
 const title = <div className="flex items-center gap-4 h-full"><Link href="/plan" aria-label="Back to plans" className="glass-button w-10 h-10 rounded-xl border-foreground/10 flex items-center justify-center hover:bg-foreground/5"><ChevronLeft className="w-5 h-5" /></Link><h1 className="text-xl font-black tracking-tight line-clamp-1">Plan details</h1></div>;

 return <div className="flex flex-col pb-32"><Header title={title} subtitle={subtitle}/><main className="px-4 sm:px-6 w-full max-w-6xl mx-auto space-y-7">
  <GlassCard className="relative overflow-hidden p-5 sm:p-8 border-brand-primary/20 bg-gradient-to-br from-brand-primary/[0.10] via-transparent to-transparent">
   <div className="absolute -right-10 -top-14 w-44 h-44 rounded-full bg-brand-primary/10 blur-3xl pointer-events-none"/>
   <div className="relative flex flex-wrap justify-between items-start gap-4"><div className="min-w-0"><p className="text-xs font-black tracking-[0.18em] uppercase text-brand-primary">Your training plan</p><h2 className="text-2xl sm:text-3xl font-black tracking-tight mt-2 break-words">{name}</h2><p className="text-sm text-foreground/60 mt-2">{format(start,"d MMM yyyy")} – {format(end,"d MMM yyyy")}</p></div><span className="inline-flex items-center gap-1.5 rounded-full border border-brand-primary/25 bg-brand-primary/10 text-brand-primary text-xs font-bold px-3 py-1.5"><span className="w-1.5 h-1.5 rounded-full bg-current"/>{status}</span></div>
   <div className="relative grid grid-cols-2 sm:grid-cols-3 gap-3 mt-6"><div className="rounded-2xl bg-foreground/[0.04] p-4"><p className="text-xs text-foreground/55 flex items-center gap-1.5"><CalendarDays className="w-3.5 h-3.5"/>Plan duration</p><p className="font-black text-lg mt-1">{plan.numWeeks} weeks</p></div><div className="rounded-2xl bg-foreground/[0.04] p-4"><p className="text-xs text-foreground/55 flex items-center gap-1.5"><Clock3 className="w-3.5 h-3.5"/>{isUpcoming ? "Starts in" : "Plan week"}</p><p className="font-black text-lg mt-1">{isUpcoming ? `${Math.abs(daysSinceStart)} days` : isDraft ? "Not started" : `Week ${currentWeek}`}</p></div><div className="rounded-2xl bg-foreground/[0.04] p-4 col-span-2 sm:col-span-1"><p className="text-xs text-foreground/55 flex items-center gap-1.5"><CircleCheck className="w-3.5 h-3.5"/>Schedule</p><p className="font-black text-lg mt-1">{isCompleted ? "Plan ended" : isUpcoming ? "Coming up" : `${remaining} days remaining`}</p></div></div>
   {!isDraft && !isDeleted && <div className="relative mt-5"><div className="flex justify-between gap-2 text-xs font-bold text-foreground/55"><span>Time through plan</span><span>{progress}%</span></div><div className="mt-2 h-2 rounded-full bg-foreground/10 overflow-hidden"><div className="h-full rounded-full bg-brand-primary" style={{width:`${progress}%`}}/></div><p className="text-xs text-foreground/45 mt-2">Based on the plan dates, not workout completion.</p></div>}
  </GlassCard>
  <Link href={`/plan/${plan.id}/report`} className="glass rounded-2xl p-4 sm:p-5 flex items-center gap-4 border border-brand-primary/20 hover:bg-brand-primary/5 transition-colors group"><div className="w-11 h-11 shrink-0 rounded-xl bg-brand-primary/10 flex items-center justify-center"><FileBarChart2 className="w-5 h-5 text-brand-primary"/></div><div className="flex-1 min-w-0"><p className="font-black">{isCompleted ? "View your plan recap" : "View progress report"}</p><p className="text-xs text-foreground/55 mt-1">Explore consistency, training volume and exercise progress.</p></div><ArrowRight className="w-5 h-5 text-foreground/50 group-hover:translate-x-1 transition-transform shrink-0"/></Link>
  <WeeklySchedule templates={templates} startDate={plan.startDate} numWeeks={plan.numWeeks} initialWeek={isUpcoming || isDraft ? 1 : Math.min(calendarWeeksInPlan(plan.startDate, plan.numWeeks), calendarWeekIndex(plan.startDate, toLocalDayString(today)) + 1)}/>
  <PlanActionButtons planId={plan.id} currentWeeks={plan.numWeeks} showDuplicate={isCompleted || isDeleted} canTerminate={isActive} canExtend={!isDeleted}/>
 </main></div>;
}
