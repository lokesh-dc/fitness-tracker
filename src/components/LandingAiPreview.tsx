"use client";

import { useState } from "react";
import { ArrowRight, CalendarClock, Dumbbell, ListChecks, Sparkles, Wind, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import styles from "./landing.module.css";

interface AiExample {
	title: string;
	shortTitle: string;
	icon: LucideIcon;
	description: string;
	inputs: [string, string][];
	result: string;
	output: [string, string][];
	note: string;
}

const examples: AiExample[] = [
	{
		icon: ListChecks,
		title: "Generate a training plan",
		shortTitle: "Plan generator",
		description: "Draft a multi-week program based on your goals, schedule, experience, and equipment.",
		inputs: [["Goal", "Build muscle · Intermediate"], ["Schedule", "4 days a week · 60 min"], ["Equipment", "Barbell and dumbbells"]],
		result: "Upper / lower split",
		output: [["Monday", "Upper body"], ["Tuesday", "Lower body"], ["Thursday", "Upper body"], ["Friday", "Lower body"]],
		note: "Review and edit exercises, sets, and reps before you save the plan.",
	},
	{
		icon: Dumbbell,
		title: "Find exercises for your session",
		shortTitle: "Exercise suggestions",
		description: "Choose target muscles and available equipment. Get suggestions you can add to your workout.",
		inputs: [["Target muscles", "Chest and triceps"], ["Equipment", "Dumbbells and a bench"], ["Note", "I’m training at home"]],
		result: "Exercise suggestions",
		output: [["Incline dumbbell press", "Chest"], ["Dumbbell floor press", "Chest"], ["Overhead triceps extension", "Triceps"]],
		note: "Pick the suggestions that fit your session.",
	},
	{
		icon: CalendarClock,
		title: "Catch up on a missed workout",
		shortTitle: "Missed workouts",
		description: "When you miss yesterday’s planned workout, AI can combine selected exercises with today’s session.",
		inputs: [["Missed session", "Pull day"], ["Today’s plan", "Leg day"], ["Time budget", "Today’s planned duration"]],
		result: "Combined session",
		output: [["Squat", "3 × 6"], ["Pull-up", "3 × 6"], ["Romanian deadlift", "3 × 10"], ["Dumbbell row", "2 × 10"]],
		note: "The combined session prioritizes key lifts to fit the time available.",
	},
	{
		icon: Wind,
		title: "Get a session-specific cooldown",
		shortTitle: "Cooldowns",
		description: "After you log a workout, AI can suggest stretches and hold times for the muscles you trained.",
		inputs: [["Completed session", "Push day"], ["Logged exercises", "Bench press, shoulder press, triceps pushdown"]],
		result: "Cooldown stretches",
		output: [["Doorway chest stretch", "30 sec"], ["Cross-body shoulder stretch", "30 sec per side"], ["Overhead triceps stretch", "20 sec per side"]],
		note: "The suggestions use the exercises from that session.",
	},
];

export function LandingAiPreview() {
	const [selected, setSelected] = useState(0);
	const example = examples[selected];

	return (
		<div className="grid gap-4 lg:grid-cols-[minmax(16rem,0.78fr)_minmax(0,1.6fr)] lg:gap-6">
			<div role="group" aria-label="AI feature examples" className="grid grid-cols-2 content-start gap-2 lg:grid-cols-1">
				{examples.map(({ icon: Icon, title, shortTitle, description }, index) => (
					<button
						key={title}
						type="button"
						aria-controls="landing-ai-example"
						aria-pressed={selected === index}
						onClick={() => setSelected(index)}
						className={cn(
							"grid h-full content-start gap-2 rounded-xl border p-2.5 text-left transition-colors sm:grid-cols-[2rem_minmax(0,1fr)] sm:gap-3 sm:p-3.5",
							selected === index ? "border-brand-primary/40 bg-brand-primary/12" : "border-foreground/12 bg-foreground/[0.035] hover:border-brand-primary/30 hover:bg-foreground/8",
						)}
					>
						<span className={cn("grid size-8 place-items-center rounded-lg", selected === index ? "bg-brand-primary/20 text-brand-primary" : "bg-foreground/8 text-foreground/75")}>
							<Icon aria-hidden="true" className="size-4" />
						</span>
						<span className="min-w-0">
							<span className="flex items-center justify-between gap-1 text-sm font-semibold text-foreground">
								<span className="sm:hidden">{shortTitle}</span>
								<span className="hidden sm:inline">{title}</span>
								<ArrowRight aria-hidden="true" className={cn("size-3.5 shrink-0 text-brand-primary", selected !== index && "opacity-0")} />
							</span>
							<span className="mt-1 hidden leading-relaxed text-foreground/70 sm:block sm:text-[0.8125rem]">{description}</span>
						</span>
					</button>
				))}
			</div>

			<div id="landing-ai-example" className={cn(styles.aiStage, "flex min-w-0 flex-col rounded-[1.4rem] border border-foreground/12 p-3.5 sm:p-5 lg:p-6")}>
				<div className="flex items-center gap-2 border-b border-white/10 pb-3 text-xs font-semibold text-foreground/85">
					<Sparkles aria-hidden="true" className="size-3.5 shrink-0 text-brand-primary" />
					Example · {example.title}
				</div>
				<p className="mt-2.5 text-xs leading-relaxed text-foreground/75 sm:hidden">{example.description}</p>
				<div key={example.title} className={cn(styles.previewEnter, "my-auto grid min-w-0 gap-3 py-3 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] sm:gap-4")}>
					<div className="min-w-0 rounded-xl border border-white/10 bg-background/60 p-3 sm:p-3.5">
						<h3 className="text-xs font-semibold text-foreground/75">What you give it</h3>
						<dl className="mt-3 space-y-2.5">
							{example.inputs.map(([label, value]) => (
								<div key={label}>
									<dt className="text-[0.6875rem] text-foreground/65">{label}</dt>
									<dd className="mt-0.5 text-xs font-semibold leading-snug text-foreground sm:text-[0.8125rem]">{value}</dd>
								</div>
							))}
						</dl>
					</div>
					<div className="min-w-0 rounded-xl border border-foreground/12 bg-brand-primary/8 p-3 sm:p-3.5">
						<p className="text-xs font-semibold text-foreground/80">What it suggests</p>
						<h3 className="mt-1 font-display text-lg font-bold leading-tight tracking-tight text-foreground">{example.result}</h3>
						<ul className="mt-2 divide-y divide-white/10">
							{example.output.map(([label, value], index) => (
								<li key={label} className={cn(styles.previewEnter, "grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-2 py-1.5 text-xs")} style={{ animationDelay: `${index * 45}ms` }}>
									<span className="min-w-0 font-medium text-foreground">{label}</span>
									<span className="text-right text-foreground/80">{value}</span>
								</li>
							))}
						</ul>
					</div>
				</div>
				<p className="border-t border-white/10 pt-3 text-xs leading-relaxed text-foreground/75">{example.note}</p>
			</div>
		</div>
	);
}
