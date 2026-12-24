import Link from "next/link";
import { SiteFooter, SiteHeader } from "./components/SiteChrome";

export default function NotFound() {
  return (
    <><SiteHeader />
      <main className="personPage" id="main-content">
        <section className="personLoading"><h1>Page not found</h1><p>The person may have left the list, or the address may be wrong.</p><Link href="/">Search all MLAs and MPs</Link></section>
      </main>
      <SiteFooter /></>
  );
}
