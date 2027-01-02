import { escapeHtml, style } from '../company-names/pages';

export interface Count {
  label: string;
  views: number;
}
export interface Visits {
  total: number;
  days: Count[];
  sites: Count[];
}
/** Null means it couldn't be read. */
export interface Stats {
  mainSiteViews: number | null;
  visits: Visits | null;
  wayInVisits: Visits | null;
  reports: number | null;
  companies: { day: string; name: string }[] | null;
}

export const DAYS_SHOWN = 30;
export const SITES_SHOWN = 20;

const extraStyle = `
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(7.5rem, 1fr)); gap: 0.75rem; margin: 0; }
  .tiles > div { display: flex; flex-direction: column; justify-content: space-between; padding: 1rem; background: var(--surface); border: 1px solid var(--line); border-radius: 6px; }
  .tiles dt { color: var(--muted); }
  .tiles dd { margin: 0; font-size: 2rem; font-weight: 700; line-height: 1.2; }
  .tiles .none { font-size: 1rem; line-height: 2.4; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 0.45rem 0; border-bottom: 1px solid var(--line); text-align: left; overflow-wrap: anywhere; }
  tr > :last-child { padding-left: 1rem; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }`;

/** Company names and the sites that linked here come from strangers, so everything is escaped. */
export function statsPage({ mainSiteViews, visits, wayInVisits, reports, companies }: Stats): string {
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
${tile('Main site', mainSiteViews)}
${tile('Attack View', visits && visits.total)}
${tile('Way In', wayInVisits && wayInVisits.total)}
${tile('Reports', reports)}
${tile('Companies', companies && companies.length)}
</dl>
<p class="muted">All-time totals: visits to each site, Attack View reports opened, and company names sent. The main site includes the blog and leaves out repeat visits. The other two count them, so don’t add the three together. Moving between pages on Way In counts as one visit.</p>
${section('Companies', companies && table(['Name', 'Date sent'], companies.map(({ name, day }) => [name, formatDay(day)]), 'No names yet.'))}
${visitSections('Attack View', visits)}
${visitSections('Way In', wayInVisits)}
</main>
</body>
</html>`;
}

function visitSections(site: string, visits: Visits | null): string {
  return section(`${site} visits, last ${DAYS_SHOWN} days with any`, visits && table(['Day', 'Visits'],
    visits.days.map(({ label, views }) => [formatDay(label), formatCount(views)]), 'No visits yet.'))
    + section(`Where ${site} visits came from, all time`, visits && table(['Site', 'Visits'],
      visits.sites.map(({ label, views }) => [label || 'Opened directly, or the site didn’t say', formatCount(views)]), 'No visits yet.'));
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

const formatCount = (count: number) => count.toLocaleString('en-GB');
const formatDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
