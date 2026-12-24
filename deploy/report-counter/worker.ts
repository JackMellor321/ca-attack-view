/**
 * Counts how many reports have been opened. The page asks for a blank image, and this adds one to a total.
 * It stores that one number: no date, no IP address, and nothing about the visitor or their export.
 */
interface Statement {}
export interface Env {
  DB: {
    prepare(sql: string): Statement;
    batch(statements: Statement[]): Promise<unknown>;
  };
}

const createTable = 'CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY CHECK (id = 1), opened INTEGER NOT NULL)';
const addOne = 'INSERT INTO reports (id, opened) VALUES (1, 1) ON CONFLICT DO UPDATE SET opened = opened + 1';

const headers = {
  'Cache-Control': 'no-store',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // The address must match exactly, so nothing can be passed along with it.
    const { pathname, search } = new URL(request.url);
    if (pathname !== '/report-opened' || search) return new Response('Not found', { status: 404, headers });
    if (isFromThePage(request)) {
      try {
        await env.DB.batch([env.DB.prepare(createTable), env.DB.prepare(addOne)]);
      } catch (error) {
        console.error('Could not count this report', error);
      }
    }
    return new Response(null, { status: 204, headers });
  },
};

/** Browsers set these headers themselves, so another site can't add to the total. A script still could. */
function isFromThePage({ method, headers }: Request): boolean {
  return method === 'GET'
    && headers.get('Sec-Fetch-Site') === 'same-origin'
    && headers.get('Sec-Fetch-Dest') === 'image';
}
