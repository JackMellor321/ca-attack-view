import { formPage, messagePage } from './pages';

/**
 * The optional company name page. It's separate from the app, so it never has an export to send.
 * It stores the name and the date. Nothing here can read the list back: that takes a Cloudflare sign-in.
 */
interface Statement {
  bind(...values: unknown[]): Statement;
}
export interface Env {
  DB: {
    prepare(sql: string): Statement;
    batch(statements: Statement[]): Promise<{ results: unknown[] }[]>;
  };
}

/** Far more than a form with one name needs. */
const MAX_BODY_BYTES = 2048;
const MAX_NAME_LENGTH = 100;
/** Limits how much junk a bot could add, without having to look at anyone's IP address. */
const MAX_NAMES_A_DAY = 100;

const createTable = `CREATE TABLE IF NOT EXISTS companies (
  recorded_on TEXT NOT NULL,
  name TEXT NOT NULL COLLATE NOCASE,
  PRIMARY KEY (recorded_on, name)
)`;

// Sending the same name twice in a day changes nothing. No row comes back once the day is full.
const addName = `INSERT INTO companies (recorded_on, name)
  SELECT date('now'), ?1
  WHERE (SELECT COUNT(*) FROM companies WHERE recorded_on = date('now')) < ${MAX_NAMES_A_DAY}
  ON CONFLICT DO UPDATE SET name = name
  RETURNING name`;

const deleteOldNames = `DELETE FROM companies WHERE recorded_on < date('now', '-12 months')`;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    const { method } = request;
    if (pathname === '/company' && method === 'POST') return save(request, env);
    if (pathname !== '/company' && pathname !== '/company/thanks') {
      return html(messagePage('Page not found', 'There’s nothing at this address.'), 404);
    }
    if (method !== 'GET' && method !== 'HEAD') {
      return html(messagePage('That didn’t work', 'This page can’t do that.'), 405, { Allow: 'GET, HEAD' });
    }
    return html(pathname === '/company'
      ? formPage()
      : messagePage('Thank you', 'Your company’s name has been recorded. You can close this tab.'));
  },

  async scheduled(_: unknown, env: Env): Promise<void> {
    await env.DB.batch([env.DB.prepare(createTable), env.DB.prepare(deleteOldNames)]);
  },
};

async function save(request: Request, env: Env): Promise<Response> {
  // Browsers set this header themselves, so another site can't send the form for someone.
  if (request.headers.get('Sec-Fetch-Site') !== 'same-origin') {
    return html(messagePage('That didn’t work', 'The name has to be sent from the form on this site.'), 403);
  }
  if (!(Number(request.headers.get('Content-Length') ?? Infinity) <= MAX_BODY_BYTES)) {
    return html(formPage('That’s too long to be a company name.'), 413);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return html(formPage('The form didn’t arrive properly. Please try again.'), 400);
  }

  const thanks = new Response(null, { status: 303, headers: { Location: '/company/thanks', 'Cache-Control': 'no-store' } });
  // People can't see this box, so only a bot fills it in.
  if (form.get('leave_empty')) return thanks;

  const name = tidy(form.get('company'));
  const problem = findProblem(name);
  if (problem) return html(formPage(problem, name), 400);

  try {
    const [, added] = await env.DB.batch([env.DB.prepare(createTable), env.DB.prepare(addName).bind(name)]);
    if (!added?.results.length) return html(formPage('No more names can be recorded today. Please try again tomorrow.', name), 429);
  } catch {
    // The error could contain the name, so it isn't logged.
    console.error('Could not save a company name');
    return html(formPage('The name couldn’t be saved. Please try again later.', name), 503);
  }
  return thanks;
}

/** Removes invisible characters, including those that reverse the text around them. */
function tidy(value: unknown): string {
  return typeof value === 'string' ? value.normalize('NFC').replace(/\s+/g, ' ').replace(/\p{C}/gu, '').trim() : '';
}

function findProblem(name: string): string | null {
  if (!name) return 'Enter your company’s name.';
  if (name.length > MAX_NAME_LENGTH) return `Use ${MAX_NAME_LENGTH} characters or fewer.`;
  // A spreadsheet can run a cell that starts with a symbol such as =, so this protects an exported list too.
  if (!/^[\p{L}\p{N}]/u.test(name)) return 'Start the name with a letter or a number.';
  if (/:\/\/|\S@\S/.test(name)) return 'Enter a name, not a web or email address.';
  return null;
}

function html(body: string, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      // No scripts at all, and the form can only be sent to this site.
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      'Cache-Control': 'no-store, no-transform',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Resource-Policy': 'same-origin',
      ...extra,
    },
  });
}
