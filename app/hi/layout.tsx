import type { ReactNode } from "react";

export default function HindiLayout({ children }: { children: ReactNode }) {
  return <div className="hindi" lang="hi">{children}</div>;
}
