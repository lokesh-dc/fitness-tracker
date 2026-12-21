"use client";

import { useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";

export function WorkoutMergePrompt({ yesterdaySplitName }: { yesterdaySplitName: string }) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const handleMerge = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/workout/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json();

      if (!res.ok || data.empty) {
        setError(data.error || "Couldn’t merge yesterday’s workout. You can still start today’s session.");
        setIsLoading(false);
        return;
      }

      router.push(`/workout?mode=LIVE_SESSION&mergedId=${data.mergedId}`);
    } catch {
      setError("Couldn’t connect. Try again or start today’s session.");
      setIsLoading(false);
    }
  };

  return (
    <div className="rounded-xl border border-foreground/10 px-3">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <p className="min-w-0 py-2 text-sm text-foreground/75">Missed {yesterdaySplitName} yesterday?</p>
        <button
          type="button"
          onClick={handleMerge}
          disabled={isLoading}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md px-1 text-sm font-semibold text-brand-primary disabled:opacity-60"
        >
          {isLoading && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
          {isLoading ? "Merging…" : "Merge workouts"}
        </button>
      </div>
      {error && (
        <p role="alert" className="flex items-start gap-2 pb-2 text-xs text-red-600 dark:text-red-400">
          <AlertCircle aria-hidden="true" className="size-4 shrink-0" /> {error}
        </p>
      )}
    </div>
  );
}
