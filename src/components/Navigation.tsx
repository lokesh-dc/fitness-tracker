"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
	LayoutDashboard,
	BarChart2,
	Dumbbell,
	CalendarRange,
	Play,
	Activity,
	Trophy,
	Menu,
	X,
} from "lucide-react";
import { cn } from "@/lib/utils";

const navItems = [
	{ href: "/dashboard", icon: LayoutDashboard, label: "Home", bottomBar: true },
	{ href: "/plan", icon: CalendarRange, label: "Plan", bottomBar: true },
	{ href: "/workout", icon: Dumbbell, label: "Workout", bottomBar: true, isAction: true },
	{ href: "/workouts", icon: Activity, label: "History", bottomBar: false },
	{ href: "/analytics", icon: BarChart2, label: "Analytics", bottomBar: true },
	{ href: "/muscle-groups", icon: Trophy, label: "Muscles", bottomBar: true },
	{ href: "/exercises", icon: Dumbbell, label: "Exercises", bottomBar: false },
];

const bottomNavItems = navItems.filter((item) => item.bottomBar);
const drawerNavItems = [...bottomNavItems, ...navItems.filter((item) => !item.bottomBar)];

function isNavigationHidden(pathname: string) {
	return pathname === "/" || pathname.startsWith("/auth");
}

function isMobileNavigationHidden(pathname: string) {
	return isNavigationHidden(pathname) ||
		pathname === "/workout" ||
		pathname === "/onboarding" ||
		pathname === "/plan/designer" ||
		pathname === "/plan/generate" ||
		pathname.startsWith("/profile");
}

function isNavItemActive(pathname: string, href: string) {
	return pathname === href || pathname.startsWith(`${href}/`);
}

export function Navigation() {
	const pathname = usePathname();
	if (isNavigationHidden(pathname)) return null;

	const isMobileNavHidden = isMobileNavigationHidden(pathname);
	const isActive = (href: string) => isNavItemActive(pathname, href);

	return (
		<>
			{/* Bottom Navigation (Mobile Only) */}
			{!isMobileNavHidden ? (
				<nav
					id="mobile-bottom-nav"
					aria-label="Main navigation"
					className="fixed bottom-0 left-0 right-0 z-50 grid h-[calc(5rem_+_env(safe-area-inset-bottom))] grid-cols-5 place-items-center glass rounded-t-[2.5rem] border-t border-foreground/10 px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_40px_rgba(0,0,0,0.1)] md:hidden">
					{bottomNavItems.map((item) => {
						if (item.isAction) {
							return (
								<Link
									key={item.href}
									href={item.href}
									className="flex flex-col items-center -mt-5 group transition-all">
									<div className="flex size-12 items-center justify-center rounded-full border-4 border-background bg-black shadow-[0_10px_20px_rgba(0,0,0,0.2)] transition-all group-hover:scale-110 active:scale-95 min-[380px]:size-14">
										<div className="flex size-9 items-center justify-center rounded-full bg-brand-primary min-[380px]:size-11">
											<Play aria-hidden="true" className="ml-0.5 size-4 fill-current text-black min-[380px]:size-5" />
										</div>
									</div>
									<span className="mt-2 text-[10px] font-semibold text-foreground/65 group-hover:text-brand-primary">
										{item.label}
									</span>
								</Link>
							);
						}

						return (
							<Link
								key={item.href}
								href={item.href}
								aria-current={isActive(item.href) ? "page" : undefined}
								className={cn(
									"flex min-h-11 w-full min-w-0 flex-col items-center justify-center transition-colors",
									isActive(item.href)
										? "text-brand-primary"
									: "text-foreground/65 hover:text-foreground",
								)}>
								<item.icon
									aria-hidden="true"
									className={cn(
										"w-5 h-5",
										isActive(item.href) && "stroke-[3px]",
									)}
								/>
								<span className="mt-1.5 text-[10px] font-semibold">
									{item.label}
								</span>
							</Link>
						);
					})}
				</nav>
			) : null}

			{/* Sidebar Navigation (Desktop Only) */}
			<nav aria-label="Main navigation" className="fixed left-0 top-0 bottom-0 w-20 glass border-r border-foreground/10 hidden md:flex flex-col items-center py-8 space-y-8 z-50">
				<Link
					href="/dashboard"
					className="w-12 h-12 rounded-2xl bg-brand-primary flex items-center justify-center shadow-[0_0_20px_rgba(249,115,22,0.4)] mb-8 hover:scale-105 active:scale-95 transition-all cursor-pointer">
					<Dumbbell className="w-6 h-6 text-black" />
				</Link>

				{navItems.map((item) => (
					<Link
						key={item.href}
						href={item.href}
						aria-label={item.label}
						aria-current={isActive(item.href) ? "page" : undefined}
						className={cn(
							"p-3 rounded-2xl transition-all relative group",
							isActive(item.href)
								? "text-brand-primary bg-foreground/5 shadow-inner"
								: "text-foreground/40 hover:text-foreground hover:bg-foreground/5",
						)}>
						<item.icon className="w-6 h-6" />

						{/* Tooltip for desktop */}
						<div className="absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-lg bg-black text-white text-[10px] font-black uppercase tracking-widest opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all whitespace-nowrap shadow-xl z-50">
							{item.label}
							<div className="absolute left-[-4px] top-1/2 -translate-y-1/2 border-[4px] border-transparent border-r-black"></div>
						</div>

						{isActive(item.href) && (
							<div className="absolute left-0 top-1/4 bottom-1/4 w-1 bg-brand-primary rounded-full" />
						)}
					</Link>
				))}
			</nav>
		</>
	);
}

export function MobileNavigationMenu() {
	const pathname = usePathname();
	const dialogRef = useRef<HTMLDialogElement>(null);
	const dialogId = useId();
	const titleId = useId();
	const [open, setOpen] = useState(false);

	useEffect(() => {
		const dialog = dialogRef.current;
		return () => dialog?.close();
	}, [pathname]);

	useEffect(() => {
		if (!open) return;

		const desktop = window.matchMedia("(min-width: 768px)");
		const closeOnDesktop = () => {
			if (desktop.matches) dialogRef.current?.close();
		};
		desktop.addEventListener("change", closeOnDesktop);
		closeOnDesktop();
		return () => desktop.removeEventListener("change", closeOnDesktop);
	}, [open]);

	if (isMobileNavigationHidden(pathname) || pathname.startsWith("/onboarding/")) return null;

	return (
		<>
			<button
				type="button"
				aria-label="Open navigation menu"
				aria-haspopup="dialog"
				aria-expanded={open}
				aria-controls={dialogId}
				onClick={() => {
					dialogRef.current?.showModal();
					setOpen(true);
				}}
				className="glass-button size-11 shrink-0 rounded-xl text-foreground/80 hover:text-foreground md:hidden">
				<Menu aria-hidden="true" className="size-5" />
			</button>

			<dialog
				id={dialogId}
				ref={dialogRef}
				data-mobile-navigation
				aria-labelledby={titleId}
				onClose={() => setOpen(false)}
				onClick={(event) => {
					if (event.target === event.currentTarget) event.currentTarget.close();
				}}
				className="fixed inset-y-0 left-0 right-auto m-0 h-dvh max-h-none w-[min(19rem,calc(100vw_-_2.5rem))] max-w-none overflow-y-auto overscroll-contain border-r border-foreground/10 bg-background p-0 text-foreground shadow-2xl backdrop:bg-black/60 motion-safe:animate-[mobile-menu-enter_180ms_ease-out_both] md:hidden">
				<div className="min-h-full px-4 pb-[calc(1rem_+_env(safe-area-inset-bottom))] pt-[calc(1rem_+_env(safe-area-inset-top))]">
					<div className="flex items-center justify-between gap-3 border-b border-foreground/10 pb-3">
						<h2 id={titleId} className="px-2 text-lg font-bold tracking-tight">Navigation</h2>
						<button
							type="button"
							autoFocus
							aria-label="Close navigation menu"
							onClick={() => dialogRef.current?.close()}
							className="grid size-11 place-items-center rounded-xl text-foreground/70 hover:bg-foreground/5 hover:text-foreground">
							<X aria-hidden="true" className="size-5" />
						</button>
					</div>
					<nav aria-label="Mobile navigation menu" className="mt-3 space-y-1">
						{drawerNavItems.map((item, index) => {
							const active = isNavItemActive(pathname, item.href);
							return (
								<div key={item.href} className={cn(index === bottomNavItems.length && "mt-3 border-t border-foreground/10 pt-3")}>
									<Link
										href={item.href}
										aria-current={active ? "page" : undefined}
										onClick={() => dialogRef.current?.close()}
										className={cn(
											"flex min-h-12 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors",
											active ? "bg-brand-primary/10 text-brand-primary" : "text-foreground/80 hover:bg-foreground/5 hover:text-foreground",
										)}>
										<item.icon aria-hidden="true" className="size-5 shrink-0" />
										{item.label === "History" ? "Workout History" : item.label}
									</Link>
								</div>
							);
						})}
					</nav>
				</div>
			</dialog>
		</>
	);
}
