"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";
import { clearFilters, clearFiltersOnArrival } from "@/lib/url-state";

const PAGES_WITH_FILTERS = ["/", "/map"];

/** A link that opens the home page or the map without filters. Next.js would reuse the address the page was first opened with. */
export default function PageLink({ href, ...rest }: ComponentProps<typeof Link> & { href: string }) {
  const here = usePathname();
  const path = href.split("#")[0];
  return (
    <Link href={href} onNavigate={(event) => {
      if (!PAGES_WITH_FILTERS.includes(path)) return;
      if (path !== here) return clearFiltersOnArrival();
      event.preventDefault();
      clearFilters(true);
      window.scrollTo(0, 0);
    }} {...rest} />
  );
}
