"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Check, Dumbbell, Pause, Play, RotateCcw, Sparkles, Timer, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";
import styles from "./landing.module.css";

const steps = [
	{ id: "plan", label: "AI plan", icon: Sparkles, start: 0, end: 25 },
	{ id: "log", label: "Log sets", icon: Dumbbell, start: 25, end: 62 },
	{ id: "progress", label: "Track PRs", icon: TrendingUp, start: 62, end: 90 },
] as const;

const lastTick = steps[steps.length - 1].end;
const motionQuery = "(prefers-reduced-motion: reduce)";
const planDays = [["Mon", "Upper body"], ["Tue", "Lower body"], ["Thu", "Upper body"], ["Fri", "Lower body"]];
const weights = [60, 62.5, 65, 67.5, 70, 72.5];

function subscribeToMotion(onChange: () => void) {
	const media = window.matchMedia(motionQuery);
	media.addEventListener("change", onChange);
	return () => media.removeEventListener("change", onChange);
}

const prefersReducedMotion = () => window.matchMedia(motionQuery).matches;
const serverPrefersReducedMotion = () => true;

export function LandingProductPreview() {
	const reducedMotion = useSyncExternalStore(subscribeToMotion, prefersReducedMotion, serverPrefersReducedMotion);
	const previewRef = useRef<HTMLDivElement>(null);
	const [tick, setTick] = useState(0);
	const [playback, setPlayback] = useState<boolean | null>(null);
	const [visible, setVisible] = useState(false);
	const finished = tick === lastTick;
	const playing = (playback ?? !reducedMotion) && !finished;

	useEffect(() => {
		if (!previewRef.current) return;
		const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.3 });
		observer.observe(previewRef.current);
		return () => observer.disconnect();
	}, []);

	useEffect(() => {
		if (!visible || !playing) return;
		let lastUpdate = performance.now();
		const timer = window.setInterval(() => {
			const elapsedTicks = Math.floor((performance.now() - lastUpdate) / 100);
			if (elapsedTicks === 0) return;
			lastUpdate += elapsedTicks * 100;
			setTick((value) => Math.min(lastTick, value + elapsedTicks));
		}, 100);
		return () => window.clearInterval(timer);
	}, [visible, playing]);

	const active = steps.find(({ end }) => tick < end) ?? steps[steps.length - 1];
	const elapsed = tick - active.start;
	const completedSets = elapsed < 9 ? 1 : elapsed < 22 ? 2 : 3;

	function togglePlayback() {
		if (finished) setTick(0);
		setPlayback(!playing);
	}

	return (
		<div ref={previewRef} className={cn(styles.preview, "min-w-0 overflow-hidden rounded-3xl border border-foreground/12 bg-[#151515]")}>
			<div className="flex min-h-11 items-center justify-between gap-2 border-b border-foreground/10 px-3.5 sm:px-5">
				<span className="inline-flex items-center gap-2 text-xs font-semibold text-foreground/75">
					<Dumbbell aria-hidden="true" className="size-4 text-brand-primary" /> Sample workout
				</span>
				<button type="button" onClick={togglePlayback} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-xs font-semibold text-foreground/80 hover:text-foreground" aria-label={playing ? "Pause preview" : finished ? "Replay preview" : "Play preview"}>
					{playing ? <Pause aria-hidden="true" className="size-3.5" /> : finished ? <RotateCcw aria-hidden="true" className="size-3.5" /> : <Play aria-hidden="true" className="size-3.5" />}
					{playing ? "Pause" : finished ? "Replay" : "Play"}
				</button>
			</div>

			<div id="training-film" className="isolate min-h-[16.25rem] bg-background/45 p-3.5 sm:min-h-[17.5rem] sm:p-5">
				<div key={active.id} className={cn(styles.scene, "grid content-start gap-3")}>
					{active.id === "plan" && (
						<>
							<div className="flex flex-wrap items-end justify-between gap-2">
								<div>
									<p className="text-xs text-foreground/65">Build muscle · 4 days a week</p>
									<h2 className="mt-1 font-display text-xl font-bold tracking-tight sm:text-2xl">Upper / lower split</h2>
								</div>
								<span className="inline-flex items-center gap-1 rounded-full border border-brand-primary/30 bg-brand-primary/10 px-2.5 py-1 text-xs font-semibold text-brand-primary">
									<Sparkles aria-hidden="true" className="size-3.5" /> AI draft
								</span>
							</div>
							<ul className="grid grid-cols-2 gap-1.5 sm:gap-2">
								{planDays.map(([day, session], index) => (
									<li key={day} className={cn(styles.stagger, "flex flex-wrap items-baseline gap-x-2 rounded-xl border border-foreground/10 bg-foreground/5 px-2.5 py-2.5 text-xs sm:px-3 sm:text-sm")} style={{ animationDelay: `${index * 85}ms` }}>
										<span className="font-semibold text-brand-primary">{day}</span>
										<span className="font-semibold">{session}</span>
									</li>
								))}
							</ul>
							<p className="text-xs text-foreground/65">Review the draft and edit it before you train.</p>
						</>
					)}

					{active.id === "log" && (
						<>
							<div className="flex flex-wrap items-end justify-between gap-2">
								<div>
									<p className="text-xs text-foreground/65">Upper body · Working sets</p>
									<h2 className="mt-1 font-display text-xl font-bold tracking-tight sm:text-2xl">Bench press</h2>
								</div>
								<span className="inline-flex items-center gap-1.5 rounded-lg bg-brand-primary/12 px-2.5 py-1.5 text-xs font-semibold tabular-nums text-brand-primary">
									<Timer aria-hidden="true" className="size-3.5" /> Rest 1:{String(30 - Math.floor(elapsed / 10)).padStart(2, "0")}
								</span>
							</div>
							<ol className="space-y-1.5">
								{[67.5, 70, 72.5].map((weight, index) => (
									<li key={weight} className={cn(
										"grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl border px-2.5 py-2 text-xs transition-colors sm:px-3 sm:text-sm",
										index < completedSets ? "border-brand-primary/25 bg-brand-primary/8" : "border-foreground/10 bg-foreground/5",
									)}>
										<span className="text-foreground/70">Set {index + 1}</span>
										<span className="font-semibold tabular-nums">{weight} kg × 6</span>
										<span className="justify-self-end text-brand-primary">
											{index < completedSets ? <Check aria-label="Logged" className={cn(styles.setCheck, "size-4")} /> : <span className="text-foreground/65">Next</span>}
										</span>
									</li>
								))}
							</ol>
						</>
					)}

					{active.id === "progress" && (
						<>
							<div className="flex flex-wrap items-end justify-between gap-2">
								<div>
									<p className="text-xs text-foreground/65">Bench press · Best set across six sessions</p>
									<h2 className="mt-1 font-display text-xl font-bold tracking-tight sm:text-2xl">72.5 kg × 6</h2>
								</div>
								<span className={cn(styles.setCheck, "rounded-lg bg-brand-primary px-2.5 py-1.5 text-xs font-bold text-black")}>New PR</span>
							</div>
							<div role="img" aria-label="Best set weights in kilograms: 60, 62.5, 65, 67.5, 70 and 72.5." className="flex h-[6rem] items-end gap-2 border-b border-foreground/15 sm:gap-3">
								{weights.map((weight, index) => (
									<span key={weight} aria-hidden="true" className={cn(styles.chartBar, "flex-1 rounded-t-md", index === weights.length - 1 ? "bg-brand-primary" : "bg-brand-primary/35")} style={{ height: `${weight / weights[weights.length - 1] * 100}%`, animationDelay: `${index * 75}ms` }} />
								))}
							</div>
							<p className="text-xs text-foreground/65">Compare your best sets across sessions.</p>
						</>
					)}
				</div>
			</div>

			<div className="grid grid-cols-3 gap-1 border-t border-foreground/10 p-1.5 sm:gap-1.5 sm:p-2" role="group" aria-label="Workout preview steps">
				{steps.map(({ id, label, icon: Icon, start }) => (
					<button
						key={id}
						type="button"
						aria-pressed={active.id === id}
						aria-controls="training-film"
						onClick={() => { setPlayback(false); setTick(id === "progress" ? lastTick : start); }}
						className={cn("flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-lg px-1 text-xs font-semibold transition-colors", active.id === id ? "bg-brand-primary/15 text-brand-primary" : "text-foreground/70 hover:bg-foreground/8 hover:text-foreground")}
					>
						<Icon aria-hidden="true" className="size-3.5 shrink-0" /> {label}
					</button>
				))}
			</div>
			<div aria-hidden="true" className="h-0.5 bg-foreground/7">
				<div className={cn(styles.previewProgress, "h-full origin-left bg-brand-primary")} style={{ transform: `scaleX(${tick / lastTick})` }} />
			</div>
		</div>
	);
}
