"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { SITE_URL } from "../../lib/site";

const MEASUREMENT_ID = "G-05RGPX99SC";

declare global {
  interface Window { dataLayer?: unknown[] }
}

function gtag(...command: unknown[]): void;
function gtag() {
  // Google's script ignores commands that are not an "arguments" object.
  // eslint-disable-next-line prefer-rest-params
  (window.dataLayer ??= []).push(arguments);
}

let started = false;

/** Counts one view per page on the main site only. Filters and searches also change the address, so the path decides. */
export default function GoogleAnalytics() {
  const path = usePathname();
  useEffect(() => {
    if (window.location.origin !== SITE_URL) return;
    if (started) {
      gtag("event", "page_view", { page_location: window.location.href, page_title: document.title });
      return;
    }
    started = true;
    gtag("js", new Date());
    // This counts the first page by itself, even with send_page_view set to false.
    gtag("config", MEASUREMENT_ID);
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
    document.head.appendChild(script);
  }, [path]);
  return null;
}
