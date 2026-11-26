import { Metadata } from "next";
import { Header } from "@/components/Header";
import { getExerciseExplorerData } from "@/app/actions/exercises";
import { ExercisesExplorerClient } from "./ExercisesExplorerClient";

export const metadata: Metadata = {
	title: "Exercise Explorer | FitTrack",
	description:
		"Explore exercises per muscle group, browse library movements, and inspect your strength progression timelines.",
};

export const dynamic = "force-dynamic";

export default async function ExercisesPage() {
	const exercises = await getExerciseExplorerData();

	return (
		<div className="flex flex-col min-h-screen">
			<Header
				title="Exercise Explorer"
				subtitle="Browse movements & PR timelines"
				showBack
				backHref="/dashboard"
			/>

			<main className="flex-1 px-4 sm:px-6 pb-28 md:pb-16 max-w-5xl mx-auto w-full transition-all duration-500 animate-in fade-in slide-in-from-bottom-4">
				<ExercisesExplorerClient initialExercises={exercises} />
			</main>
		</div>
	);
}

