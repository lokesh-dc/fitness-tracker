import type { Metadata } from "next";
import { getExercisesMostImproved } from "@/app/actions/analytics";
import { MostImprovedExerciseList } from "@/components/analytics/MostImprovedExerciseList";
import { Header } from "@/components/Header";

export const metadata: Metadata = {
  title: "Most Improved | Analytics",
  description: "See which exercises gained the most estimated one-rep-max strength in the last three weeks.",
};

export default async function MostImprovedPage() {
  const { exercises, windowDays } = await getExercisesMostImproved();

  return (
    <div className="flex flex-col">
      <Header title="Most Improved" subtitle={`Last ${windowDays} days`} />
      <main className="w-full flex-1 px-4 pb-12 sm:px-6">
        <MostImprovedExerciseList exercises={exercises} windowDays={windowDays} />
      </main>
    </div>
  );
}
