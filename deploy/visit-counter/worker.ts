/**
 * Used by CA Attack View (wrangler.toml) and Way In (way-in.toml), each with its own database.
 * Counts page views at Cloudflare, so the page itself never has to send anything.
 * It keeps one total for each day and linking site. Nothing about the visitor, and not the time.
 */
interface Statement {
  bind(...values: unknown[]): Statement;
}
export interface Env {
  DB: {
    prepare(sql: string): Statement;
    batch(statements: Statement[]): Promise<unknown>;
  };
  /** Set for a site with many pages, so reading five of them is one visit and not five. */
  ARRIVALS_ONLY?: string;
}
interface Context {
  passThroughOnException(): void;
  waitUntil(promise: Promise<unknown>): void;
}

/** A bot can claim to come from anywhere. Past this many sites in a day, new ones share one row. */
const MAX_SITES_A_DAY = 200;

const SISTER_SITE = 'another mellorsec.co.uk site';

const createTable = `CREATE TABLE IF NOT EXISTS visits (
  day TEXT NOT NULL,
  came_from TEXT NOT NULL,
  views INTEGER NOT NULL,
  PRIMARY KEY (day, came_from)
)`;

const addOne = `INSERT INTO visits (day, came_from, views)
  SELECT date('now'), CASE
    WHEN EXISTS (SELECT 1 FROM visits WHERE day = date('now') AND came_from = ?1)
      OR (SELECT COUNT(*) FROM visits WHERE day = date('now')) < ${MAX_SITES_A_DAY}
    THEN ?1 ELSE 'other sites' END, 1
  WHERE true
  ON CONFLICT DO UPDATE SET views = views + 1`;

export default {
  async fetch(request: Request, env: Env, ctx: Context): Promise<Response> {
    // If this Worker ever crashes, Cloudflare serves the page without it.
    ctx.passThroughOnException();
    const response = await fetch(request);
    // The visitor gets the page straight away, and the count is saved afterwards.
    if (isPageView(request, response) && !(env.ARRIVALS_ONLY && cameFromSamePages(request))) ctx.waitUntil(count(referringSite(request), env));
    return response;
  },
};

async function count(cameFrom: string, env: Env): Promise<void> {
  try {
    await env.DB.batch([env.DB.prepare(createTable), env.DB.prepare(addOne).bind(cameFrom)]);
  } catch (error) {
    console.error('Could not count this visit', error);
  }
}

function isPageView({ method, headers }: Request, { status }: Response): boolean {
  return method === 'GET'
    && (status === 200 || status === 304)
    && headers.get('Sec-Fetch-Dest') === 'document'
    && !headers.has('Sec-Purpose')
    && !/bot|crawl|spider|preview|headless/i.test(headers.get('User-Agent') ?? '');
}

function cameFromSamePages({ headers }: Request): boolean {
  return headers.get('Sec-Fetch-Site') === 'same-origin';
}

function referringSite({ headers }: Request): string {
  const referrer = headers.get('Referer') ?? '';
  if (URL.canParse(referrer)) return new URL(referrer).hostname;
  // CA Attack View and Way In never send their address, but the browser still says the link was on the same domain.
  return headers.get('Sec-Fetch-Site') === 'same-site' ? SISTER_SITE : '';
}
