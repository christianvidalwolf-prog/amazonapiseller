import type { ReactNode } from "react";

// The page shows the current year and month: rendered at build time, it would keep those of the last deployment.
export const dynamic = "force-dynamic";

export default function SalesLayout({ children }: { children: ReactNode }) {
  return children;
}
