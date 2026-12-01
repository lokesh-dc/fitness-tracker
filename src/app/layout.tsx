import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/Providers";
import LayoutShell from "@/components/ui/LayoutShell";
import NextTopLoader from "nextjs-toploader";
import { Suspense } from "react";
import { LaunchScreen } from "@/components/ui/LaunchScreen";

import "@/app/globals.css";

const appleStartupSizes = [
	[750, 1334, 2], [828, 1792, 2], [1125, 2436, 3], [1242, 2688, 3],
	[1170, 2532, 3], [1179, 2556, 3], [1284, 2778, 3], [1290, 2796, 3],
	[1206, 2622, 3], [1320, 2868, 3], [1536, 2048, 2], [1640, 2360, 2],
	[1668, 2388, 2], [2048, 2732, 2],
];

export const metadata: Metadata = {
	title: "Fitness Tracker",
	description: "Premium Workout & Progress Tracking",
	appleWebApp: {
		capable: true,
		statusBarStyle: "black-translucent",
		title: "Fitness Tracker",
		startupImage: appleStartupSizes.map(([width, height, scale]) => ({
			url: `/splash/${width}x${height}.png`,
			media: `(device-width: ${width / scale}px) and (device-height: ${height / scale}px) and (-webkit-device-pixel-ratio: ${scale}) and (orientation: portrait)`,
		})),
	},
	icons: { apple: "/icon-192x192.png" },
	formatDetection: {
		telephone: false,
	},
};

export const viewport: Viewport = {
	themeColor: "#0d0d0d",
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


