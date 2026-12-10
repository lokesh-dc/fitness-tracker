"use client";

import { useId, useMemo, useState } from "react";
import { ArrowUpRight, ChevronDown, TrendingUp } from "lucide-react";
import Link from "next/link";
import type { ExerciseImprovement } from "@/lib/exercise-improvement";
import { cn } from "@/lib/utils";
import { AnalyticsTabs } from "./AnalyticsTabs";
import { ExerciseProgressInline } from "./ExerciseProgressInline";

const formatNumber = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
const formatDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });

export function MostImprovedExerciseList({
  exercises,
  windowDays,
}: {
  exercises: ExerciseImprovement[];
  windowDays: number;
}) {
  const [sortBy, setSortBy] = useState<"percent" | "kg">("percent");
  const [openExercise, setOpenExercise] = useState<string | null>(null);
  const ranked = useMemo(() => sortBy === "percent"
    ? exercises
    : [...exercises].sort((a, b) => b.deltaKg - a.deltaKg || b.deltaPercent - a.deltaPercent), [exercises, sortBy]);
  const leader = exercises[0];

  return (
    <div className="space-y-8">
      <AnalyticsTabs />

      <section className="grid gap-5 lg:grid-cols-[1fr_auto] lg:items-center">
        <div className="space-y-3">
          <h2 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">Strength gains</h2>
          <p className="max-w-2xl text-sm leading-relaxed text-foreground/65">
            Compare your best estimated one-rep max in the last {windowDays} days with your best before that period.
            For a new exercise, your first session sets the baseline.
          </p>
        </div>
        {leader && (
          <div className="flex min-w-0 items-center gap-4 rounded-2xl border border-foreground/10 bg-foreground/[0.02] p-4 lg:max-w-sm">
            <TrendingUp aria-hidden="true" className="size-9 shrink-0 rounded-xl bg-emerald-500/10 p-2 text-emerald-600 dark:text-emerald-400" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground/60">Largest percentage gain</p>
              <p className="mt-0.5 break-words font-bold text-foreground">{leader.exerciseName}</p>
            </div>
            <p className="ml-auto shrink-0 text-xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
              +{formatNumber.format(leader.deltaPercent)}%
            </p>
          </div>
        )}
      </section>

      {ranked.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-foreground/15 px-5 py-12 text-center">
          <h3 className="text-base font-bold text-foreground">No strength gains recorded in this period</h3>
          <p className="mt-2 text-sm text-foreground/60">Exercises appear here once they beat an earlier weighted session.</p>
        </div>
      ) : (
        <section className="space-y-3" aria-label="Exercise improvement rankings">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-bold text-foreground">
              Improved exercises <span className="ml-1 text-sm font-semibold tabular-nums text-foreground/55">({ranked.length})</span>
            </h3>
            <div role="group" aria-label="Rank by" className="inline-flex gap-1 rounded-xl border border-foreground/10 bg-foreground/[0.02] p-1">
              {(["percent", "kg"] as const).map((sort) => (
                <button
                  key={sort}
                  type="button"
                  aria-pressed={sortBy === sort}
                  onClick={() => setSortBy(sort)}
                  className={cn(
                    "rounded-lg px-3 py-2 text-xs font-semibold transition-colors",
                    sortBy === sort ? "bg-foreground text-background" : "text-foreground/65 hover:bg-foreground/5 hover:text-foreground",
                  )}>
                  {sort === "percent" ? "Gain %" : "Gain in kg"}
                </button>
              ))}
            </div>
          </div>

          <ol className="overflow-hidden rounded-2xl border border-foreground/10 bg-foreground/[0.02]">
            {ranked.map((exercise, index) => (
              <ExerciseImprovementRow
                key={exercise.exerciseName}
                exercise={exercise}
                rank={index + 1}
                rankBy={sortBy}
                expanded={openExercise === exercise.exerciseName}
                onToggle={() => setOpenExercise((current) => current === exercise.exerciseName ? null : exercise.exerciseName)}
              />
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function ExerciseImprovementRow({
  exercise,
  rank,
  rankBy,
  expanded,
  onToggle,
}: {
  exercise: ExerciseImprovement;
  rank: number;
  rankBy: "percent" | "kg";
  expanded: boolean;
  onToggle: () => void;
}) {
  const detailId = useId();
  const percent = `+${formatNumber.format(exercise.deltaPercent)}%`;
  const kg = `+${formatNumber.format(exercise.deltaKg)} kg`;

  return (
    <li className="border-b border-foreground/10 last:border-b-0">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={detailId}
        onClick={onToggle}
        className="flex w-full items-center gap-2.5 px-3 py-4 text-left transition-colors hover:bg-foreground/5 focus-visible:-outline-offset-2 sm:gap-4 sm:px-5">
        <span className="min-w-5 shrink-0 text-center text-xs font-bold tabular-nums text-foreground/50">
          <span className="sr-only">Rank </span>{rank}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm font-bold text-foreground sm:text-base">{exercise.exerciseName}</span>
          <span className="mt-0.5 block text-xs text-foreground/60">{exercise.muscleGroup}</span>
        </span>
        <span className="shrink-0 text-right tabular-nums">
          <span className="block text-sm font-extrabold text-emerald-600 dark:text-emerald-400">{rankBy === "kg" ? kg : percent}</span>
          <span className="block text-xs font-semibold text-foreground/65">{rankBy === "kg" ? percent : kg}</span>
        </span>
        <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 text-foreground/55 transition-transform", expanded && "rotate-180")} />
      </button>
      <div id={detailId} hidden={!expanded} className="border-t border-foreground/10 px-4 pb-6 pt-4 sm:px-6">
        {expanded && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
              <p className="text-sm text-foreground/70">
                Est. 1RM <strong className="text-foreground">{formatNumber.format(exercise.baselineOneRM)} → {formatNumber.format(exercise.bestOneRM)} kg</strong>
              </p>
              <p className="text-xs text-foreground/60">
                Best on {formatDate.format(new Date(exercise.bestDate))} · {exercise.sessionsInWindow} {exercise.sessionsInWindow === 1 ? "session" : "sessions"} in period
              </p>
            </div>
            <ExerciseProgressInline data={exercise.dataPoints} prDate={exercise.bestDate} exerciseName={exercise.exerciseName} />
            <Link
              href={`/analytics/exercise-timeline?exercise=${encodeURIComponent(exercise.exerciseName)}`}
              className="mt-7 inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-semibold text-brand-primary hover:bg-brand-primary/10">
              Full timeline
              <ArrowUpRight aria-hidden="true" className="size-4" />
            </Link>
          </>
        )}
      </div>
    </li>
  );
}
