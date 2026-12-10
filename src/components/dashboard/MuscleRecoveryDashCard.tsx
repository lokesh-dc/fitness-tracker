import { Suspense } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { getMuscleRecovery } from "@/app/actions/analytics";
import { MuscleRecoveryMap } from "@/components/analytics/MuscleRecoveryMap";
import { GlassCard } from "@/components/ui/GlassCard";

async function DashboardRecoveryMap() {
  const recovery = await getMuscleRecovery();
  return <MuscleRecoveryMap recovery={recovery} variant="dashboard" />;
}

export function MuscleRecoveryDashCard() {
  return (
    <section aria-labelledby="dashboard-recovery-title" className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 id="dashboard-recovery-title" className="font-display text-xl font-bold tracking-tight">
          Muscle recovery
        </h2>
        <Link
          href="/analytics#muscle-recovery"
          className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg text-xs font-semibold text-orange-800 hover:underline dark:text-orange-200"
        >
          View details
          <ArrowUpRight aria-hidden="true" className="size-3.5" />
        </Link>
      </div>
      <Suspense fallback={
        <GlassCard className="grid min-h-[17rem] place-items-center p-4">
          <p role="status" className="text-sm text-foreground/70">Loading muscle recovery…</p>
        </GlassCard>
      }>
        <DashboardRecoveryMap />
      </Suspense>
    </section>
  );
}
