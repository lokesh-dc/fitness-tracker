import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { LandingContent } from "@/components/LandingContent";
import { authOptions } from "@/lib/auth";

export const metadata: Metadata = {
	title: "TRAK.FIT | AI Workout Planner & Strength Training Log",
	description:
		"Build an AI-assisted training plan, log sets with a rest timer, and track PRs, muscle recovery, sleep, and body weight.",
};

type Props = {
	searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export default async function LandingPage({ searchParams }: Props) {
	const params = await searchParams;
	if (params.demo === "true") redirect("/dashboard?demo=true");

	const session = await getServerSession(authOptions);
	if (session) redirect("/dashboard");

	return <LandingContent />;
}
