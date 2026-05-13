import type { ReactNode } from "react";

type BadgeTone = "neutral" | "ok" | "warn" | "bad";

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: BadgeTone }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
