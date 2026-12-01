import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/Providers";
import LayoutShell from "@/components/ui/LayoutShell";
import NextTopLoader from "nextjs-toploader";
import { Suspense } from "react";
import { LaunchScreen } from "@/components/ui/LaunchScreen";

import "@/app/globals.css";

export const metadata: Metadata = {
	title: "Fitness Tracker",
	description: "Premium Workout & Progress Tracking",
	appleWebApp: {
		capable: true,
		statusBarStyle: "black-translucent",
		title: "Fitness Tracker",
	},
	formatDetection: {
		telephone: false,
	},
};

export const viewport: Viewport = {
	themeColor: "#000000",
	width: "device-width",
	initialScale: 1,
	maximumScale: 1,
	userScalable: false,
};

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isDemoSession } from "@/lib/demo";
import { DemoBanner } from "@/components/demo/DemoBanner";
import { DemoExitModal } from "@/components/demo/DemoExitModal";

async function AppContent({ children }: { children: React.ReactNode }) {
	const session = await getServerSession(authOptions);
	const isDemo = isDemoSession(session);

	return (
		<>
				<NextTopLoader
					color="var(--brand-accent)"
					height={3}
					showSpinner={false}
					shadow="0 0 10px var(--brand-accent), 0 0 5px var(--brand-accent)"
				/>
				<Providers>
					<div className={isDemo ? "demo-active" : undefined}>
						{isDemo && <DemoBanner />}
						<LayoutShell>{children}</LayoutShell>
						{isDemo && <DemoExitModal />}
					</div>
				</Providers>
		</>
	);
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
	return (
		<html lang="en" suppressHydrationWarning>
			<body>
				<Suspense fallback={<LaunchScreen />}>
					<AppContent>{children}</AppContent>
				</Suspense>
			</body>
		</html>
	);
}


