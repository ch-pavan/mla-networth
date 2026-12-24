import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import {
  SITE_DESCRIPTION,
  SITE_KEYWORDS,
  SITE_NAME,
  SITE_TITLE,
  SITE_URL,
  absoluteUrl,
} from "../lib/site";
import "./globals.css";

/** Where this build is hosted; canonical addresses always use SITE_URL instead. */
function hostedRoot(): URL {
  let root = new URL(SITE_URL);
  try {
    if (process.env.NEXT_PUBLIC_SITE_URL) root = new URL(process.env.NEXT_PUBLIC_SITE_URL);
  } catch {
    /* keep the default */
  }
  if (!root.pathname.endsWith("/")) root.pathname += "/";
  return root;
}

const pageRoot = hostedRoot();
const socialImage = [{
  url: new URL("og.png", pageRoot),
  width: 1200,
  height: 630,
  alt: "NetaWorth: declared assets of India’s elected representatives",
}];

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  keywords: SITE_KEYWORDS,
  applicationName: SITE_NAME,
  authors: [{ name: SITE_NAME, url: SITE_URL }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  category: "politics",
  icons: {
    icon: [
      { url: new URL("favicon.ico", pageRoot), sizes: "48x48" },
      { url: new URL("favicon.svg", pageRoot), type: "image/svg+xml" },
    ],
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: absoluteUrl("/"),
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: socialImage,
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: socialImage.map((image) => image.url),
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? {
        verification: {
          google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
        },
      }
    : {}),
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-IN">
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
