"use client";

import { useState, useEffect, memo } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { ChevronDown, History } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { getExerciseHistory, type ExerciseHistorySession } from "@/app/actions/exercise-history";
import { cn } from "@/lib/utils";
import { ExerciseHistoryGraph } from "./ExerciseHistoryGraph";

type Props = {
  exerciseName: string;
  exerciseId?: string;
  beforeDate: string;
  onCopySets?: (sets: ExerciseHistorySession["sets"]) => void;
  onPlateauDetected?: (
    detected: boolean,
    sessions: ExerciseHistorySession[],
  ) => void;
};

export const ExerciseHistoryCard = memo(function ExerciseHistoryCard({
  exerciseName,
  exerciseId,
  beforeDate,
  onCopySets,
  onPlateauDetected,
}: Props) {
  const [sessions, setSessions] = useState<ExerciseHistorySession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [expandedIndices, setExpandedIndices] = useState<number[]>([]);

  useEffect(() => {
    let isMounted = true;

    async function fetchData() {
      setLoading(true);
      setError(false);
      try {
        const result = await getExerciseHistory(exerciseName, { exerciseId, beforeDate });
        if (isMounted) {
          setSessions(result.sessions);
          if (onPlateauDetected) {
            onPlateauDetected(result.plateauDetected, result.sessions);
          }
        }
      } catch (err) {
        console.error("Failed to fetch exercise history:", err);
        if (isMounted) {
          setError(true);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    fetchData();

    return () => {
      isMounted = false;
    };
  }, [exerciseName, exerciseId, beforeDate, onPlateauDetected]);

  const recentSessions = sessions.slice(0, 5);

  const toggleExpand = (index: number) => {
    setExpandedIndices((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]
    );
  };

  return (
    <div className="space-y-3 mt-4">
      {/* History Graph before History List - plots all entries (up to 10) */}
      {!loading && !error && sessions.length > 0 && (
        <ExerciseHistoryGraph sessions={sessions} exerciseName={exerciseName} />
      )}

      <div className="flex items-center space-x-2 ml-2 mb-1">
        <History className="w-3 h-3 text-foreground/40" />
        <h3 className="text-[10px] font-black text-foreground/40 uppercase tracking-widest">
          Recent History
        </h3>
      </div>

      <GlassCard className="p-2 space-y-1">
        {loading ? (
          <div className="space-y-2 p-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 w-full bg-foreground/5 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center text-[10px] font-bold text-foreground/40 uppercase tracking-widest">
            Could not load history.
          </div>
        ) : recentSessions.length === 0 ? (
          <div className="p-8 text-center text-[10px] font-bold text-foreground/40 uppercase tracking-widest">
            No previous sessions found for this exercise.
          </div>
        ) : (
          recentSessions.map((session, idx) => (
            <div key={session.day} className="border-b last:border-0 border-foreground/5">
              <button
                type="button"
                onClick={() => toggleExpand(idx)}
                aria-expanded={expandedIndices.includes(idx)}
                className="w-full flex items-center justify-between p-3 hover:bg-foreground/5 transition-colors rounded-xl text-left"
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-bold">
                  <span className="text-foreground/40 w-12">{session.date}</span>
                  <span className="text-foreground/60">{session.totalSets} sets</span>
                  <span className="text-foreground/60">{session.topSetReps} reps</span>
                  <span className="text-foreground">{session.topSetWeight}kg</span>
                  {session.estimated1RM !== null && (
                    <span className="text-brand-primary">~{session.estimated1RM}kg 1RM</span>
                  )}
                </div>
                <div className={cn("transition-transform duration-200 shrink-0", expandedIndices.includes(idx) && "rotate-180")}>
                  <ChevronDown className="w-4 h-4 text-foreground/20" />
                </div>
              </button>

              <AnimatePresence>
                {expandedIndices.includes(idx) && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <div className="px-3 pb-3 space-y-2 pt-2 border-t border-foreground/5">
                      {session.sets.map((set, sIdx) => (
                        <div key={sIdx} className="flex justify-between items-center text-[10px]">
                          <span className="text-foreground/40 uppercase tracking-widest font-medium">Set {sIdx + 1}</span>
                          <span className="font-bold text-foreground/80">{set.weight}kg × {set.reps}</span>
                        </div>
                      ))}
                      {onCopySets && (
                        <button
                          type="button"
                          onClick={() => onCopySets(session.sets)}
                          className="rounded-lg border border-brand-primary/30 px-3 py-2 text-xs font-semibold text-brand-primary hover:bg-brand-primary/10">
                          Copy weight and reps
                        </button>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))
        )}
      </GlassCard>
    </div>
  );
});

export function ExpandableExerciseHistory(props: Omit<Props, "onPlateauDetected" | "onCopySets">) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="border-t border-foreground/5 px-4 py-2 md:px-5">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center justify-between rounded-lg py-2 text-left text-xs font-semibold text-foreground/70 hover:text-foreground">
        Exercise history
        <ChevronDown aria-hidden="true" className={cn("size-4", expanded && "rotate-180")} />
      </button>
      {expanded && <ExerciseHistoryCard {...props} />}
    </div>
  );
}
