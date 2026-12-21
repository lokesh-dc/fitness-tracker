import type { ReactNode } from "react";

export default function AnalyticsLayout({ children }: { children: ReactNode }) {
  return <div className="pb-[calc(5rem_+_env(safe-area-inset-bottom))] md:pb-0">{children}</div>;
}
