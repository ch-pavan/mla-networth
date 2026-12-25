"use client";

import Link from "next/link";
import { useState } from "react";
import { publicUrl } from "../../lib/public-url";

export type HindiMember = [path: string, name: string, english: string, place: string];

/** Finds a member by Hindi or English name, or by seat. The list loads when the box is first used. */
export default function HindiSearch() {
  const [members, setMembers] = useState<HindiMember[] | null>(null);
  const [typed, setTyped] = useState("");
  const load = () => {
    if (!members) fetch(publicUrl("/hi/members")).then((response) => response.json() as Promise<HindiMember[]>).then(setMembers).catch(() => {});
  };
  const words = typed.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length && members ? members.filter((member) => {
    const text = member.slice(1).join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  }).slice(0, 12) : [];
  return (
    <div className="hindiSearch">
      <input type="search" value={typed} onFocus={load} onChange={(event) => { load(); setTyped(event.target.value); }} placeholder="नाम या क्षेत्र खोजें" aria-label="नाम या क्षेत्र खोजें" />
      {found.length > 0 && <ul>{found.map(([path, name, english, place]) => <li key={path}><Link href={`/hi/${path}`}>{name}</Link><span><i lang="en">{english}</i> · {place}</span></li>)}</ul>}
      {words.length > 0 && members && !found.length && <p>कोई नतीजा नहीं मिला। यहां अभी सिर्फ़ दस राज्यों के नाम हैं।</p>}
    </div>
  );
}
