import { escapeHtml, style } from '../company-names/pages';

export interface VisitRow {
  day: string;
  cameFrom: string;
  views: number;
}
/** Null means it couldn't be read. */
export interface Stats {
  mainSiteViews: number | null;
  visits: VisitRow[] | null | 'no token';
  reports: number | null;
  companies: { day: string; name: string }[] | null;
}

const DAYS_SHOWN = 30;
const SITES_SHOWN = 20;

const extraStyle = `
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr)); gap: 0.75rem; margin: 0; }
  .tiles > div { padding: 1rem; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; }
  .tiles dt { color: var(--muted); }
  .tiles dd { margin: 0; font-size: 2rem; font-weight: 700; line-height: 1.2; }
  .tiles .none { font-size: 1rem; line-height: 2.4; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 0.45rem 0; border-bottom: 1px solid var(--line); text-align: left; overflow-wrap: anywhere; }
  tr > :last-child { padding-left: 1rem; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }`;

/** Company names and the sites that linked here come from strangers, so everything is escaped. */
export function statsPage({ mainSiteViews, visits, reports, companies }: Stats): string {
  const visitRows = Array.isArray(visits) ? visits : null;
  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Site stats | mellorsec</title>
<style>${style}${extraStyle}
</style>
</head>
<body>
<main class="wrap">
<h1>Site stats</h1>
<dl class="tiles">
${tile('Main site and blog views', mainSiteViews)}
${tile('Attack View visits', visitRows && sum(visitRows))}
${tile('Reports opened', reports)}
${tile('Company names', companies && companies.length)}
</dl>
<p class="muted">Attack View visits cover the last three months, because Cloudflare deletes them after that. The other numbers are all-time. The main site leaves out repeat visits and Attack View doesn’t, so don’t add the two together.</p>
${section('Companies', companies && table(['Name', 'Date sent'], companies.map(({ name, day }) => [name, formatDay(day)]), 'No names yet.'))}
${visits === 'no token'
    ? section('Attack View visits', '<p>The token that reads these isn’t set up yet. The steps are in deploy/README.md, under “See all the stats together”.</p>')
    : section(`Attack View visits, last ${DAYS_SHOWN} days with any`, visitRows && table(['Day', 'Visits'], totals(visitRows, ({ day }) => day)
      .sort(([a], [b]) => b.localeCompare(a)).slice(0, DAYS_SHOWN).map(([day, views]) => [formatDay(day), formatCount(views)]), 'No visits yet.'))
      + section('Where Attack View visits came from', visitRows && table(['Site', 'Visits'], totals(visitRows, ({ cameFrom }) => cameFrom)
        .sort(([, a], [, b]) => b - a).slice(0, SITES_SHOWN).map(([site, views]) => [site || 'Opened directly, or the site didn’t say', formatCount(views)]), 'No visits yet.'))}
</main>
</body>
</html>`;
}

function tile(label: string, count: number | null): string {
  return `<div><dt>${label}</dt>${count === null ? '<dd class="none">Not available</dd>' : `<dd>${formatCount(count)}</dd>`}</div>`;
}

function section(title: string, content: string | null): string {
  return `<section class="panel">
<h2>${title}</h2>
${content ?? '<p>This couldn’t be read just now. Reload to try again.</p>'}
</section>
`;
}

function table(headings: [string, string], rows: [string, string][], empty: string): string {
  if (!rows.length) return `<p>${empty}</p>`;
  return `<table>
<thead><tr>${headings.map((heading) => `<th scope="col">${heading}</th>`).join('')}</tr></thead>
<tbody>
${rows.map((cells) => `<tr>${cells.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('\n')}
</tbody>
</table>`;
}

function totals(rows: VisitRow[], key: (row: VisitRow) => string): [string, number][] {
  const result = new Map<string, number>();
  for (const row of rows) result.set(key(row), (result.get(key(row)) ?? 0) + row.views);
  return [...result];
}

const sum = (rows: VisitRow[]) => rows.reduce((total, { views }) => total + views, 0);
const formatCount = (count: number) => count.toLocaleString('en-GB');
const formatDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
