import Link from "next/link";
import { Space_Grotesk } from "next/font/google";
import { Activity, ArrowRight, ArrowUpRight, CalendarDays, ChartNoAxesCombined, Dumbbell, Moon, Play, Sparkles } from "lucide-react";
import { LandingAiPreview } from "@/components/LandingAiPreview";
import { LandingProductPreview } from "@/components/LandingProductPreview";
import styles from "./landing.module.css";
import { cn } from "@/lib/utils";

const displayFont = Space_Grotesk({
	subsets: ["latin"],
	variable: "--font-grotesk",
	display: "swap",
});

const trackingFeatures = [
	{ icon: ChartNoAxesCombined, title: "Lift progress", description: "See your lift history and catch weight and rep PRs as you train." },
	{ icon: Activity, title: "Muscle recovery", description: "Check estimated readiness on a front-and-back body map." },
	{ icon: Moon, title: "Sleep and body weight", description: "Log daily check-ins and follow changes over time." },
	{ icon: CalendarDays, title: "Workout history", description: "See past sessions and find your next scheduled workout." },
];

const primaryAction = "inline-flex min-h-12 items-center justify-center gap-2.5 rounded-lg bg-brand-primary px-4 text-sm font-bold text-black transition-colors hover:bg-brand-secondary sm:px-5";
const demoAction = "inline-flex min-h-12 items-center justify-center gap-2.5 rounded-lg border border-white/20 bg-white/[0.035] px-4 text-sm font-semibold text-foreground transition-colors hover:bg-white/10 sm:px-5";
const shell = "mx-auto w-full max-w-[76rem] px-4 sm:px-8 lg:px-10";

function Wordmark() {
	return (
		<Link href="/" className="inline-flex shrink-0 items-center gap-2 font-display text-lg font-bold tracking-[-0.055em]" aria-label="TRAK.FIT home">
			<span className="grid size-8 place-items-center rounded-lg bg-brand-primary text-black">
				<Dumbbell aria-hidden="true" className="size-4.5" />
			</span>
			<span>TRAK<span className="text-brand-primary">.FIT</span></span>
		</Link>
	);
}

function LandingActions({ centered = false }: { centered?: boolean }) {
	return (
		<div className={cn("flex flex-wrap gap-2.5 sm:gap-3", centered && "justify-center")}>
			<Link href="/auth/signup" className={primaryAction}>Get started <ArrowRight aria-hidden="true" className="size-4" /></Link>
			<Link href="/dashboard?demo=true" prefetch={false} className={demoAction}>
				<Play aria-hidden="true" className="size-3.5" /> Try live demo
			</Link>
		</div>
	);
}

export function LandingContent() {
	return (
		<div className={cn("dark min-h-screen bg-background text-foreground selection:bg-brand-primary selection:text-black", displayFont.variable)}>
			<a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-lg focus:bg-brand-primary focus:px-4 focus:py-2 focus:font-semibold focus:text-black">Skip to content</a>

			<header className="sticky top-0 z-30 border-b border-white/10 bg-background/95 backdrop-blur-xl">
				<nav aria-label="Main navigation" className={cn(shell, "flex min-h-16 items-center justify-between gap-2.5")}>
					<Wordmark />
					<div className="flex items-center gap-3 text-xs font-medium text-foreground/70 sm:gap-7 sm:text-sm">
						<a href="#ai" className="flex min-h-11 items-center gap-1.5 rounded-md text-brand-primary hover:text-white">
							<Sparkles aria-hidden="true" className="hidden size-3.5 sm:block" /> AI tools
						</a>
						<a href="#product" className="hidden min-h-11 items-center rounded-md hover:text-white sm:flex">Workout preview</a>
						<a href="#features" className="hidden min-h-11 items-center rounded-md hover:text-white md:flex">Progress &amp; recovery</a>
					</div>
					<Link href="/auth/signin" className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-white/18 px-3 text-xs font-semibold hover:bg-white/8 sm:text-sm">
						Sign in <ArrowUpRight aria-hidden="true" className="size-3.5" />
					</Link>
				</nav>
			</header>

			<main id="main">
				<section aria-labelledby="landing-title" className={styles.hero}>
					<div className={cn(shell, "grid items-center gap-7 py-9 sm:gap-9 sm:py-14 md:grid-cols-[minmax(0,0.93fr)_minmax(0,1.07fr)] lg:gap-14 lg:py-20")}>
						<div className="min-w-0">
							<p className="inline-flex items-center gap-2 text-xs font-semibold text-brand-primary sm:text-sm">
								<Dumbbell aria-hidden="true" className="size-4" /> AI workout planner &amp; strength log
							</p>
							<h1 id="landing-title" className="mt-3 max-w-[13ch] text-balance font-display text-[clamp(2.5rem,5.2vw,5rem)] font-bold leading-[0.98] tracking-[-0.065em] sm:mt-4">
								Build your plan. <span className="text-brand-primary">Track your lifts.</span>
							</h1>
							<p className="mt-4 max-w-[39ch] text-pretty text-sm leading-relaxed text-foreground/75 sm:text-base lg:text-lg">
								Get an editable training program from AI, log each set with a rest timer, and see when you hit a personal record.
							</p>
							<div className="mt-5 sm:mt-6"><LandingActions /></div>
						</div>

						<div id="product" className="min-w-0 scroll-mt-20" aria-label="Workout preview">
							<LandingProductPreview />
						</div>
					</div>
				</section>

				<section id="ai" aria-labelledby="ai-title" className="scroll-mt-16 border-y border-foreground/10 bg-foreground/[0.03] text-foreground">
					<div className={cn(shell, "py-11 sm:py-15 lg:py-20")}>
						<div className="mb-5 grid items-end gap-2.5 sm:mb-7 md:grid-cols-[1.15fr_0.85fr] md:gap-6">
							<h2 id="ai-title" className="font-display text-[clamp(2rem,5.1vw,4.05rem)] font-bold leading-[1.02] tracking-[-0.065em]">
								How AI helps you train
							</h2>
							<p className="max-w-[43ch] text-sm leading-relaxed text-foreground/70 sm:text-base">
								Select a tool to see the inputs it uses, a sample result, and what you can change before you train.
							</p>
						</div>
						<LandingAiPreview />
					</div>
				</section>

				<section id="features" aria-labelledby="features-title" className={cn(shell, "scroll-mt-16 py-11 sm:py-16 lg:py-20")}>
					<div className="grid gap-5 lg:grid-cols-[0.78fr_1.22fr] lg:gap-10">
						<div>
							<h2 id="features-title" className="font-display text-[clamp(2rem,5vw,3.75rem)] font-bold leading-[1.02] tracking-[-0.065em]">
								Progress and recovery
							</h2>
							<p className="mt-3 max-w-[35ch] text-sm leading-relaxed text-foreground/70 sm:text-base">
								See how your lifts are moving and review what you’ve trained before your next session.
							</p>
						</div>
						<ul className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-foreground/10 bg-[#303030] sm:grid-cols-2">
							{trackingFeatures.map(({ icon: Icon, title, description }) => (
								<li key={title} className="bg-[#151515] p-4 sm:p-5">
									<Icon aria-hidden="true" className="mb-2.5 size-5 text-brand-primary" />
									<h3 className="font-display text-lg font-bold tracking-tight">{title}</h3>
									<p className="mt-1 text-sm leading-relaxed text-foreground/70">{description}</p>
								</li>
							))}
						</ul>
					</div>
				</section>

				<section aria-labelledby="start-title" className={cn(shell, "pb-11 sm:pb-16")}>
					<div className={cn(styles.outro, "rounded-[1.55rem] border border-brand-primary/22 px-4 py-7 text-center sm:px-8 sm:py-10")}>
						<h2 id="start-title" className="font-display text-[clamp(1.75rem,4.2vw,3.15rem)] font-bold leading-tight tracking-[-0.055em]">Start with your next workout</h2>
						<div className="mt-4"><LandingActions centered /></div>
					</div>
				</section>
			</main>

			<footer className="border-t border-white/10">
				<div className={cn(shell, "flex flex-wrap items-center justify-between gap-4 py-4 sm:py-5")}>
					<Wordmark />
					<nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-4 text-sm text-foreground/70">
						<a href="#ai" className="hover:text-white">AI tools</a>
						<a href="#product" className="hover:text-white">Workout preview</a>
						<a href="https://github.com/lokesh-dc/fitness-tracker" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-white">
							GitHub <ArrowUpRight aria-hidden="true" className="size-3.5" />
						</a>
					</nav>
				</div>
			</footer>
		</div>
	);
}
