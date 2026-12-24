import Link from "next/link";

const PAGES = [["/#search", "Search"], ["/mla", "MLAs"], ["/lok-sabha", "Lok Sabha"], ["/rajya-sabha", "Rajya Sabha"], ["/map", "Map"]];

export function SiteHeader({ current }: { current?: string }) {
  return (
    <header className="topbar personNav">
      <Link className="brand" href="/" aria-label="NetaWorth home"><span className="brandMark">न</span><span>NETA<strong>WORTH</strong></span></Link>
      <nav aria-label="Primary" className="mapPageNav">
        {PAGES.map(([href, label]) => <Link key={href} href={href} aria-current={href === current ? "page" : undefined}>{label}</Link>)}
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer>
      <Link className="brand" href="/"><span className="brandMark">न</span><span>NETA<strong>WORTH</strong></span></Link>
      <p>Figures are self-declared in election affidavits, not audited wealth.</p>
      <nav aria-label="Project information"><Link href="/about#data">Data</Link><Link href="/about#methodology">Methodology</Link><Link href="/about#corrections">Corrections</Link><Link href="/about">About</Link></nav>
      <small><a href="https://github.com/ch-pavan/mla-networth" target="_blank" rel="noreferrer">Open source</a></small>
    </footer>
  );
}

export function Breadcrumb({ items, current }: { items: { name: string; path: string }[]; current: string }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      {items.map((item) => <span key={item.path}><Link href={item.path}>{item.name}</Link> / </span>)}
      <span aria-current="page">{current}</span>
    </nav>
  );
}

export function JsonLd({ graph }: { graph: object[] }) {
  const json = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
