import type { Metadata } from "next";
import { pageMetadata } from "../../lib/page-metadata";

export const metadata: Metadata = pageMetadata({
  title: "India wealth map: MLAs and MPs by state",
  description:
    "Interactive map of declared assets for India’s sitting MLAs, Lok Sabha winners and Rajya Sabha MPs by state and constituency.",
  path: "/map",
});

export default function MapLayout({ children }: { children: React.ReactNode }) {
  return children;
}
