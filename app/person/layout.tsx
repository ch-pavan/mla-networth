import type { Metadata } from "next";

// One shared address opens every archived candidate, so search engines cannot tell them apart.
export const metadata: Metadata = {
  title: "Candidate affidavit",
  robots: { index: false, follow: true },
};

export default function CandidateLayout({ children }: { children: React.ReactNode }) {
  return children;
}
