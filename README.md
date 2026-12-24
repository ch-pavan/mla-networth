# NetaWorth

Public ledger of wealth declared by India’s elected representatives — sitting MLAs, Lok Sabha MPs, Rajya Sabha MPs, winners, and candidates from reviewed election sources.

Data comes from election affidavits (ECI / ADR / MyNeta). Figures are self-declared, not independently audited market wealth.

**Live:** [netaworth.app](https://netaworth.app)

## Prerequisites

- Node.js `22.x`
- npm (use `npm ci` for reproducible installs)

## Quick start

```bash
npm ci
npm run dev
```

The app does not require a database for the public UI.

## Architecture

Next.js App Router app. Every sitting MLA and MP has a static page at `/mla/<state>/<name-seat>`, `/lok-sabha/<state>/<name-seat>` or `/rajya-sabha/<state>/<name>`, built from `data/profiles/`. State and house pages list and link them, and `app/sitemap.ts` lists every address. The home page, map and candidate archive run in the browser and read versioned JSON under `public/data/`:

| File | Contents |
|---|---|
| `adr-sitting-mlas.json` | Nationwide sitting-MLA snapshot (ADR December 2026 PDF, plus `data/seat-changes.json`) |
| `lok-sabha-sitting-mps.json` | Sitting Lok Sabha MPs (2024 winners, plus `data/seat-changes.json`) |
| `rajya-sabha-sitting-mps.json` | Rajya Sabha MP snapshot (ADR November 2026 PDF, matching MyNeta affidavits and `data/seat-changes.json`) |
| `adr-recontest-history.json` | Affidavit-to-affidavit comparisons |
| `adr-winner-archive.json` | Assembly constituency winners |
| `lok-sabha-winner-archive.json` | Lok Sabha winners (2004–2024) |
| `candidates/index.json` (+ shards) | Candidate archive |

`data/election-manifest.json` is the reviewed source-coverage input for the candidate, winner, and recontest generators (135 included MyNeta election folders). Counts describe reviewed/imported coverage, not an exhaustive ECI census.

The browser reads these files directly. Changes to `db/`, `drizzle/`, or `app/api/` do not affect the public UI unless it is migrated to those endpoints.

### Optional D1

Cloudflare D1 and Drizzle are an unfinished path. Schema, migrations, importer, and read APIs exist for development, but there is no production database, binding, or UI integration. Do not treat D1 routes as production-ready.

## Verification

```bash
npm ci
npm run verify
```

Runs ESLint, a production build, and dataset/UI smoke tests. Separately:

```bash
npm run lint
npm run typecheck
npm run build
node --test tests/rendered-html.test.mjs
```

CI uses Node 22 on pushes to `main` and on pull requests.

## Deployment

| Target | URL | Command |
|---|---|---|
| **Vercel** (primary) | https://netaworth.app | `npm run build:vercel` |
| GitHub Pages | https://ch-pavan.github.io/mla-networth/ | `npm run build:pages` |

Pushes to `main` deploy both targets (Vercel via Git integration; Pages via `.github/workflows/pages.yml`).

Both builds exclude unfinished Cloudflare D1 routes under `app/api/`. The public UI reads `public/data/`. Canonical addresses and the sitemap always use `SITE_URL` in `lib/site.ts`, on both hosts, so search engines treat GitHub Pages as a copy. The older `netaworth.vercel.app` and `netaworth-india.vercel.app` addresses forward to it through `vercel.json`; only Google's ownership file stays reachable there.

## Data refresh runbook

Read [the data contract](data/README.md) before refreshing. Preserve source attribution and review generated diffs.

Sitting MLAs and Rajya Sabha MPs from reviewed ADR PDFs (needs Python + `pdfplumber`):

```bash
python3 scripts/extract-adr-report.py <path-to-reviewed-report.pdf> public/data/adr-sitting-mlas.json
python3 scripts/extract-adr-rajya-sabha.py <path-to-reviewed-report.pdf> public/data/rajya-sabha-sitting-mps.json
```

Both extractors stop if the rows differ from the totals printed in the report; update those totals, the page range and the source URL for a new report. Deaths, resignations, disqualifications, by-elections and party switches since a source was published go in `data/seat-changes.json`, each with a date and a source link; `npm run data:seat-changes` applies them. When a newer report already covers an entry, delete it. Then rebuild everything that depends on the snapshots, in this order:

```bash
npm run data:rajyasabha:myneta
npm run data:rajyasabha:enrich
npm run data:seat-changes
npm run data:history -- --rematch-only
npm run data:match-geo
npm run data:person-links
npm run data:sitting-histories
npm run data:profiles
npm run verify
```

`data:person-links` opens each sitting member's MyNeta page and records their older affidavits in `data/person-links.json`. It takes the list MyNeta links to that person; where there is none, it keeps an older affidavit only when the name, age and father's or spouse's name agree. Pages already read are kept in ignored `work/myneta-person-cache/`; add `-- --refresh` to read them all again, which takes about 20 minutes.

Candidate and winner archives load the reviewed election manifest. Run candidates before winners:

```bash
npm run data:candidates
npm run data:winners
npm run data:history
npm run verify
```

These hit third-party sites and can produce large diffs. Check record counts, coverage flags, timestamps, hashes, money-status totals, by-election totals, spot samples, and test failures before committing. Generators decode only the recognized MyNeta packed-row format; unknown scripts and non-contiguous ranks fail instead of silently dropping rows.

Candidate amounts use `parsed`, `nil`, `masked`, and `missing`. Only `nil` means explicitly no amount; masked/missing stay `null`. Profile lookups write to ignored `work/myneta-profile-cache/`. Winner amounts conflicting with candidate profiles land in `moneyConflicts`.

Optional SQL seed (does not migrate or touch a remote DB):

```bash
npm run data:import -- <normalized.csv-or-json> <output-seed.sql>
```

Never commit source PDFs/credentials without review. D1 is not part of production deploys.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Local development |
| `npm run build` | vinext production build |
| `npm run build:pages` | Static export for GitHub Pages |
| `npm run build:vercel` | Next.js production build for Vercel |
| `npm test` | Build + dataset/UI smoke tests |
| `npm run lint` | ESLint |
| `npm run typecheck` | Typecheck |
| `npm run verify` | Lint, typecheck, build, tests |
| `npm run data:candidates` | Refresh candidate archive |
| `npm run data:winners` | Refresh winner archive |
| `npm run data:history` | Refresh recontest history |
| `npm run data:loksabha` | Refresh Lok Sabha candidates, winners, sitting MPs |
| `npm run data:rajyasabha` | Extract Rajya Sabha sitting MPs from ADR PDF |
| `npm run data:seat-changes` | Apply deaths, resignations, by-elections and party switches to the sitting lists |
| `npm run data:person-links` | Find each sitting member's older affidavits and check they are the same person's |
| `npm run data:profiles` | Rebuild the per-person page data |
| `npm run data:match-geo` | Match assembly constituencies to AC geo |
| `npm run data:match-pc-geo` | Match Lok Sabha constituencies to PC geo |
| `npm run data:import` | Import affidavits into SQL seed |
| `npm run db:generate` | Generate Drizzle migrations |

See `data/README.md` for the data contract and source rules.
