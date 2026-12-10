"use client";

import { ArrowUpRight, ChevronDown, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface CheckInRowProps {
	icon: LucideIcon;
	label: string;
	value: string;
	note?: string;
	action: string;
	onAction: () => void;
	disabled?: boolean;
	expanded: boolean;
	detailsId: string;
	onToggle: () => void;
	tone: "sleep" | "weight";
}

const tones = {
	sleep: {
		card: "col-start-1 border-indigo-700/15 bg-gradient-to-br from-indigo-500/12 to-indigo-500/[0.035] dark:border-indigo-300/15",
		accent: "text-indigo-700 dark:text-indigo-200",
		icon: "bg-indigo-500/12 text-indigo-700 dark:text-indigo-200",
	},
	weight: {
		card: "col-start-2 border-orange-800/15 bg-gradient-to-br from-orange-500/13 to-orange-500/[0.035] dark:border-orange-300/15",
		accent: "text-orange-800 dark:text-orange-200",
		icon: "bg-orange-500/12 text-orange-800 dark:text-orange-200",
	},
};

export function CheckInRow({
	icon: Icon,
	label,
	value,
	note,
	action,
	onAction,
	disabled,
	expanded,
	detailsId,
	onToggle,
	tone,
}: CheckInRowProps) {
	const palette = tones[tone];
	return (
		<div className={cn(
			"row-start-1 flex min-w-0 flex-col rounded-[1.25rem] border lg:hidden",
			palette.card,
			expanded && tone === "sleep" && "ring-1 ring-inset ring-indigo-600/25 dark:ring-indigo-300/25",
		)}>
			<button
				type="button"
				aria-label={`${label} trends, ${[value, note].filter(Boolean).join(", ")}`}
				aria-expanded={expanded}
				aria-controls={detailsId}
				onClick={onToggle}
				className="flex min-h-25 w-full flex-1 flex-col items-start rounded-t-[1.25rem] px-3 pt-2.5 pb-2 text-left sm:px-4"
			>
				<span className="flex w-full items-center gap-1.5">
					<span className={cn("grid size-7 shrink-0 place-items-center rounded-full", palette.icon)}>
						<Icon aria-hidden="true" className="size-3.5" />
					</span>
					<span className="flex-1 text-xs font-semibold leading-tight text-foreground/80">{label}</span>
					<ChevronDown aria-hidden="true" className={cn("size-3.5 shrink-0 text-foreground/65 transition-transform", expanded && "rotate-180")} />
				</span>
				<span className={cn("mt-2 font-display font-bold leading-tight tracking-tight tabular-nums", note ? "text-[clamp(1.1rem,5.8vw,1.6rem)]" : "text-sm")}>{value}</span>
				{note && <span className="mt-0.5 text-xs text-foreground/70">{note}</span>}
			</button>
			<button
				type="button"
				aria-label={`${action} ${label.toLowerCase()}`}
				onClick={onAction}
				disabled={disabled}
				className={cn("mx-2 flex min-h-11 items-center justify-between gap-1 rounded-b-xl border-t border-foreground/10 px-1 text-xs font-semibold hover:bg-foreground/5 disabled:opacity-50 sm:px-2", palette.accent)}
			>
				{action} {tone === "sleep" ? "sleep" : "weight"}
				<ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
			</button>
		</div>
	);
}
