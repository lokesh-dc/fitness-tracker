import { getUserExercises } from "@/app/actions/analytics";
import { getExercises } from "@/app/actions/exercises";
import { ExerciseTimeline } from "@/components/analytics/ExerciseTimeline";
import { Header } from "@/components/Header";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Exercise Progress | PR Timeline",
  description: "Track your strength progression over time with detailed charts and PR milestones.",
};

export default async function ExerciseTimelinePage({
  searchParams,
}: {
  searchParams: Promise<{ exercise?: string }>;
}) {
  const { exercise: queryExercise } = await searchParams;
  const [userExerciseNames, libraryExercises] = await Promise.all([
    getUserExercises(),
    getExercises().catch(() => []),
  ]);

  // Combine user exercises + full library + queryExercise so any movement can be tracked
  const allNames = Array.from(
    new Set([
      ...(queryExercise ? [queryExercise] : []),
      ...userExerciseNames,
      ...libraryExercises.map((e) => e.name),
    ]),
  ).sort((a, b) => a.localeCompare(b));

  // Default to the query exercise if provided, or first logged exercise, or first available
  const initialExercise = queryExercise || userExerciseNames[0] || allNames[0] || "";

  return (
    <div className="flex flex-col">
      <Header title="Exercise Progress" subtitle="PR Timeline" showBack backHref="/exercises" />
      <main className="flex-1 px-4 sm:px-6 w-full pb-12 transition-all duration-500 animate-in fade-in slide-in-from-bottom-4">
        <ExerciseTimeline 
          exerciseNames={allNames} 
          initialExercise={initialExercise}
        />
      </main>
    </div>
  );
}
