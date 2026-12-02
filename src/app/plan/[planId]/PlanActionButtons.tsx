"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, ChevronDown, Copy, Edit2, Loader2, PowerOff, Trash2, TrendingUp } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { deletePlan, updatePlanWeeks, terminatePlan } from "@/app/actions/plan";
import { ExportPlanButton } from "./ExportPlanButton";
import { useSession } from "next-auth/react";
import { isDemoSession } from "@/lib/demo";
import { demoActionGuard } from "@/lib/demo-guard";

export function PlanActionButtons({ planId, currentWeeks, showDuplicate = false, canTerminate = true, canExtend = true }: {planId:string; currentWeeks:number; showDuplicate?:boolean; canTerminate?:boolean; canExtend?:boolean}) {
 const { data: session } = useSession();
 const isDemo = isDemoSession(session);
 const router = useRouter();
 const [confirm, setConfirm] = useState<"delete" | "terminate" | null>(null);
 const [busy, setBusy] = useState(false);
 const [showExtend, setShowExtend] = useState(false);
 const [error, setError] = useState("");
 const run = (action: () => Promise<void>) => demoActionGuard(isDemo, async () => { setBusy(true); setError(""); try { await action(); } catch { setError("Something went wrong. Please try again."); } finally { setBusy(false); } });
 const handleConfirm = () => run(async () => {
  const result = confirm === "delete" ? await deletePlan(planId) : await terminatePlan(planId);
  if (!result.success) throw new Error("Plan update failed");
  const wasDelete = confirm === "delete"; setConfirm(null);
  if (wasDelete) router.push("/plan");
  router.refresh();
 });
 const extend = (weeks: number) => run(async () => {
  const result = await updatePlanWeeks(planId, currentWeeks + weeks);
  if (!result.success) throw new Error("Plan update failed");
  setShowExtend(false); router.refresh();
 });
 const actionClass = "glass-button min-h-12 px-4 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors hover:bg-foreground/5 disabled:opacity-50";
 return <section className="space-y-3" aria-labelledby="manage-plan-heading">
  <div><h2 id="manage-plan-heading" className="text-xl font-black">Manage plan</h2><p className="text-sm text-foreground/55 mt-1">Make changes or keep a copy of your schedule.</p></div>
  <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-3">
   <Link href={`/plan/designer?edit=${planId}`} className={actionClass}><Edit2 className="w-4 h-4"/>Edit plan</Link>
   <ExportPlanButton planId={planId} className="min-h-12 px-4 py-3 rounded-xl font-bold text-sm normal-case tracking-normal" />
   {showDuplicate && <Link href={`/plan/designer?dup=${planId}`} className={actionClass}><Copy className="w-4 h-4"/>Duplicate</Link>}
  </div>
  <details className="group rounded-2xl border border-foreground/10 bg-foreground/[0.025]"><summary className="cursor-pointer list-none px-4 py-4 font-bold text-sm flex justify-between items-center">More plan options<ChevronDown className="w-4 h-4 text-foreground/50 transition-transform group-open:rotate-180" /></summary><div className="border-t border-foreground/10 p-4 space-y-4"><div className="flex flex-wrap gap-2">
   {canExtend && <button type="button" className={actionClass} onClick={() => setShowExtend(!showExtend)} aria-expanded={showExtend}><TrendingUp className="w-4 h-4"/>Extend plan</button>}
   {canTerminate && <button type="button" className={`${actionClass} text-orange-500`} onClick={() => {setError("");setConfirm("terminate");}}><PowerOff className="w-4 h-4"/>End after this week</button>}
   <button type="button" className={`${actionClass} text-red-500`} onClick={() => {setError("");setConfirm("delete");}}><Trash2 className="w-4 h-4"/>Delete plan</button>
  </div>{showExtend && <div className="rounded-xl bg-brand-primary/5 p-4"><p className="text-sm font-bold mb-3">Add weeks to this plan</p><div className="grid grid-cols-4 gap-2">{[1,2,4,8].map(weeks=><button key={weeks} type="button" disabled={busy} onClick={() => extend(weeks)} className="rounded-xl bg-foreground/5 py-3 text-sm font-bold hover:bg-brand-primary hover:text-black disabled:opacity-50">+{weeks} wk</button>)}</div></div>}</div></details>
  {error && !confirm && <p role="alert" className="text-sm text-red-500">{error}</p>}
  {confirm && <div role="dialog" aria-modal="true" aria-labelledby="plan-action-dialog-title" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm"><GlassCard className="max-w-md w-full p-6 space-y-5 border-orange-500/30"><div className="w-12 h-12 rounded-2xl bg-orange-500/10 flex items-center justify-center"><AlertTriangle className="w-6 h-6 text-orange-500"/></div><div><h3 id="plan-action-dialog-title" className="text-xl font-black">{confirm === "delete" ? "Delete this plan?" : "End after this week?"}</h3><p className="text-sm text-foreground/65 leading-relaxed mt-2">{confirm === "delete" ? "This plan will be hidden from your plans. Your workout data will be preserved." : "This shortens the plan to the end of the current plan week. Your existing workout data will be preserved."}</p></div>{error && <p role="alert" className="text-sm text-red-500">{error}</p>}<div className="flex gap-3"><button type="button" disabled={busy} onClick={() => setConfirm(null)} className={`${actionClass} flex-1`}>Cancel</button><button type="button" disabled={busy} onClick={handleConfirm} className="flex-1 rounded-xl bg-red-500 text-white py-3 text-sm font-bold flex justify-center items-center gap-2 disabled:opacity-50">{busy && <Loader2 className="w-4 h-4 animate-spin"/>}{confirm === "delete" ? "Delete plan" : "Confirm"}</button></div></GlassCard></div>}
 </section>;
}
