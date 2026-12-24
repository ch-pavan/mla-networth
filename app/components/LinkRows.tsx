"use client";

import type { MouseEvent, ReactNode } from "react";

/** Table rows that open their link from anywhere in the row. Ctrl or Cmd still opens a new tab. */
export default function LinkRows({ children }: { children: ReactNode }) {
  const open = (event: MouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest("a, button") || window.getSelection()?.toString()) return;
    target.closest("tr")?.querySelector("a")?.dispatchEvent(new window.MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      shiftKey: event.shiftKey,
    }));
  };
  return <tbody className="linkRows" onClick={open}>{children}</tbody>;
}
