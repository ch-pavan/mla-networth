"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import states from "../../data/hi/states.json";
import { publicUrl } from "../../lib/public-url";

const CHOICE = "netaworth-language";
const HAS_HINDI = new RegExp(`^/(?:(?:mla|lok-sabha|rajya-sabha)/(?:${Object.keys(states).join("|")})(?:/[^/]+)?/?)?$`);

function choseEnglish() {
  try {
    return window.localStorage.getItem(CHOICE) === "en";
  } catch {
    // Without storage the choice would be forgotten and the visitor sent back to Hindi each time.
    return true;
  }
}

/** Opens the Hindi page for visitors whose device is set to Hindi, unless they have switched to English. */
export function OpenInHindi() {
  const path = usePathname();
  useEffect(() => {
    if (!navigator.language.toLowerCase().startsWith("hi") || !HAS_HINDI.test(path) || window.location.search || choseEnglish()) return;
    window.location.replace(publicUrl(path === "/" ? "/hi" : `/hi${path}`));
  }, [path]);
  return null;
}

export function SwitchToEnglish() {
  const path = usePathname().replace(/^\/hi(?=\/|$)/, "") || "/";
  const remember = () => {
    try {
      window.localStorage.setItem(CHOICE, "en");
    } catch { /* OpenInHindi stays off without storage */ }
  };
  // A plain link, so the page reloads with English as its language.
  return <a href={publicUrl(path)} lang="en" onClick={remember}>Switch to English</a>;
}
