import Link from "next/link";
import Brand from "./Brand";
import PageLink from "./PageLink";
import SearchLink from "./SearchLink";

const PAGES = [["/mla", "MLAs"], ["/lok-sabha", "Lok Sabha"], ["/rajya-sabha", "Rajya Sabha"], ["/map", "Map"]];

/** `current` is the page itself; `section` is the menu page it belongs under. */
export function SiteHeader({ current, section, home = "/" }: { current?: string; section?: string; home?: string }) {
  return (
    <header className="topbar personNav">
      <PageLink className="brand" href={home} aria-label="NetaWorth home"><Brand /></PageLink>
      <nav aria-label="Primary" className="mapPageNav">
        <SearchLink />
        {PAGES.map(([href, label]) => <PageLink key={href} href={href} aria-current={href === current ? "page" : href === section ? "true" : undefined}>{label}</PageLink>)}
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer>
      <PageLink className="brand" href="/"><Brand /></PageLink>
      <p>Figures are self-declared in election affidavits, not audited wealth.</p>
      <nav aria-label="Project information"><Link href="/richest-politicians-in-india">Richest politicians</Link><Link href="/average-net-worth-of-mla-and-mp">Average net worth</Link><Link href="/about#data">Data</Link><Link href="/about#methodology">Methodology</Link><Link href="/about#corrections">Corrections</Link><Link href="/about">About</Link></nav>
      <small><a href="https://github.com/ch-pavan/mla-networth" target="_blank" rel="noreferrer">Open source</a></small>
    </footer>
  );
}

export function Breadcrumb({ items, current }: { items: { name: string; path: string }[]; current: string }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      {items.map((item) => <span key={item.path}><PageLink href={item.path}>{item.name}</PageLink> / </span>)}
      <span aria-current="page">{current}</span>
    </nav>
  );
}

export function JsonLd({ graph }: { graph: object[] }) {
  const json = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
