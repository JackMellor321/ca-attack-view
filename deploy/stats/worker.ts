import { DAYS_SHOWN, SITES_SHOWN, statsPage, type Count, type Stats, type Visits } from './page';

/**
 * A private page that shows every site's numbers together. It only reads, and it only opens for someone
 * who has signed in through Cloudflare Access.
 */
interface Database {
  prepare(sql: string): { all(): Promise<{ results: unknown[] }> };
}
export interface Env {
  VISITS: Database;
  WAY_IN_VISITS: Database;
  REPORTS: Database;
  COMPANIES: Database;
}
/** Cloudflare sets `access` only when Access has checked the visitor's sign-in. A visitor can't set it. */
interface Context {
  access?: unknown;
}

const MAIN_SITE_TOTAL = 'https://www.mellorsec.co.uk/api/views';
const TIMEOUT_MS = 8000;

const headers = {
  'Content-Type': 'text/html; charset=utf-8',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
  'Cache-Control': 'no-store, no-transform',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

export default {
  async fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
    // Comes first, so the page stays shut if Access is ever turned off or was never set up.
    if (!ctx.access) return new Response('Sign-in needed.', { status: 403, headers: { ...headers, 'Content-Type': 'text/plain' } });
    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET' } });
    if (new URL(request.url).pathname !== '/') return new Response('Not found', { status: 404, headers: { ...headers, 'Content-Type': 'text/plain' } });

    // One source being down shouldn't hide the others.
    const [mainSiteViews, visits, wayInVisits, reports, companies] = await Promise.all([
      attempt('main site views', () => readMainSiteViews()),
      attempt('visits', () => readVisits(env.VISITS)),
      attempt('Way In visits', () => readVisits(env.WAY_IN_VISITS)),
      attempt('reports', () => readReports(env.REPORTS)),
      attempt('company names', () => readCompanies(env.COMPANIES)),
    ]);
    return new Response(statsPage({ mainSiteViews, visits, wayInVisits, reports, companies }), { headers });
  },
};

/** Null means the number couldn't be read, which is different from zero. */
async function attempt<T>(what: string, read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch {
    // The error could contain a company name, so it isn't logged.
    console.error(`Could not read ${what}`);
    return null;
  }
}

async function readMainSiteViews(): Promise<number> {
  const response = await fetch(MAIN_SITE_TOTAL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Status ${response.status}`);
  const { total } = await response.json() as { total?: unknown };
  if (typeof total !== 'number') throw new Error('Not a number');
  return total;
}

/** The database adds up the totals, because nothing in it is ever deleted. */
async function readVisits(database: Database): Promise<Visits> {
  const [total, days, sites] = await Promise.all([
    rows<{ views: number | null }>(database, 'SELECT SUM(views) AS views FROM visits'),
    rows<Count>(database, `SELECT day AS label, SUM(views) AS views FROM visits GROUP BY day ORDER BY day DESC LIMIT ${DAYS_SHOWN}`),
    rows<Count>(database, `SELECT came_from AS label, SUM(views) AS views FROM visits GROUP BY came_from ORDER BY views DESC, label LIMIT ${SITES_SHOWN}`),
  ]);
  return { total: total[0]?.views ?? 0, days, sites };
}

async function readReports(database: Database): Promise<number> {
  const [row] = await rows<{ opened: number }>(database, 'SELECT opened FROM reports');
  return row?.opened ?? 0;
}

async function readCompanies(database: Database): Promise<Stats['companies']> {
  return rows(database, 'SELECT recorded_on AS day, name FROM companies ORDER BY recorded_on DESC, name');
}

async function rows<T>(database: Database, sql: string): Promise<T[]> {
  try {
    return (await database.prepare(sql).all()).results as T[];
  } catch (error) {
    // Each counter creates its table the first time it has something to save.
    if (/no such table/i.test(String(error))) return [];
    throw error;
  }
}
