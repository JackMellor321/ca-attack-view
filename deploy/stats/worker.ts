import { statsPage, type Stats, type VisitRow } from './page';

/**
 * A private page that shows every site's numbers together. It only reads, and it only opens for someone
 * who has signed in through Cloudflare Access.
 */
interface Database {
  prepare(sql: string): { all(): Promise<{ results: unknown[] }> };
}
export interface Env {
  REPORTS: Database;
  COMPANIES: Database;
  ACCOUNT_ID: string;
  /** A secret, set with "wrangler secret put". It can only read analytics. */
  ANALYTICS_TOKEN?: string;
}
/** Cloudflare sets `access` only when Access has checked the visitor's sign-in. A visitor can't set it. */
interface Context {
  access?: unknown;
}

const MAIN_SITE_TOTAL = 'https://www.mellorsec.co.uk/api/views';
const TIMEOUT_MS = 8000;

const visitsQuery = `SELECT formatDateTime(timestamp, '%Y-%m-%d') AS day, blob2 AS came_from, SUM(_sample_interval) AS views
FROM ca_attack_view_visits GROUP BY day, came_from ORDER BY day DESC LIMIT 10000 FORMAT JSON`;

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
    const [mainSiteViews, visits, reports, companies] = await Promise.all([
      attempt('main site views', () => readMainSiteViews()),
      env.ANALYTICS_TOKEN ? attempt('visits', () => readVisits(env)) : 'no token' as const,
      attempt('reports', () => readReports(env.REPORTS)),
      attempt('company names', () => readCompanies(env.COMPANIES)),
    ]);
    return new Response(statsPage({ mainSiteViews, visits, reports, companies }), { headers });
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
  return toCount((await response.json() as { total?: unknown }).total);
}

async function readVisits({ ACCOUNT_ID, ANALYTICS_TOKEN }: Env): Promise<VisitRow[]> {
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/analytics_engine/sql`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${ANALYTICS_TOKEN}` },
    body: visitsQuery,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Status ${response.status}`);
  const { data } = await response.json() as { data: { day: string; came_from: string; views: unknown }[] };
  return data.map(({ day, came_from, views }) => ({ day, cameFrom: came_from, views: toCount(views) }));
}

async function readReports(database: Database): Promise<number> {
  const [row] = await rows<{ opened: unknown }>(database, 'SELECT opened FROM reports');
  return row ? toCount(row.opened) : 0;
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

/** Large numbers can arrive as text. */
function toCount(value: unknown): number {
  const count = typeof value === 'string' && value ? Number(value) : value;
  if (typeof count !== 'number' || !Number.isFinite(count)) throw new Error('Not a number');
  return count;
}
