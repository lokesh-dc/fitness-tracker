"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { LayoutDashboard, TrendingUp, AlertTriangle, Trophy } from "lucide-react";

export function AnalyticsTabs() {
	const pathname = usePathname();

	const tabs = [
		{
			label: "Overview",
			href: "/analytics",
			icon: LayoutDashboard,
			active: pathname === "/analytics",
		},
		{
			label: "Exercise Timeline",
			href: "/analytics/exercise-timeline",
			icon: TrendingUp,
			active: pathname === "/analytics/exercise-timeline",
		},
		{
			label: "Most Improved",
			href: "/analytics/most-improved",
			icon: Trophy,
			active: pathname === "/analytics/most-improved",
		},
		{
			label: "Not Improved",
			href: "/analytics/not-improved",
			icon: AlertTriangle,
			active: pathname === "/analytics/not-improved",
		},
	];

	return (
		<nav
			aria-label="Analytics sections"
			className="grid w-fit max-w-full grid-cols-2 items-center gap-1 rounded-[1.25rem] border border-foreground/[0.06] bg-foreground/[0.02] p-1 min-[560px]:flex">
			{tabs.map((tab) => (
				<Link
					key={tab.href}
					href={tab.href}
					aria-current={tab.active ? "page" : undefined}
					className={cn(
						"inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-xs font-semibold tracking-tight transition-all min-[560px]:gap-2 min-[560px]:px-4 min-[560px]:text-[13px]",
						tab.active
							? "bg-foreground text-background"
							: "text-foreground/45 hover:bg-foreground/[0.04] hover:text-foreground/80",
					)}>
					<tab.icon
						className={cn(
							"size-3.5 shrink-0 min-[560px]:size-4",
							tab.active ? "text-brand-primary" : "text-foreground/30",
						)}
					/>
					{tab.label}
				</Link>
			))}
		</nav>
	);
}
