import { formPage, messagePage, turnstileAction } from './pages';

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
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
}

/** Room for the longest name and Turnstile's longest token, which is 2,048 characters. */
const MAX_BODY_BYTES = 4096;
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
      ? formPage(env.TURNSTILE_SITE_KEY ?? '')
      : messagePage('Thank you', 'Your company’s name has been recorded. You can close this tab.'));
  },
};

async function save(request: Request, env: Env): Promise<Response> {
  const formAgain = (error: string, status: number, name = '') => html(formPage(env.TURNSTILE_SITE_KEY ?? '', error, name), status);
  // Browsers set this header themselves, so another site can't send the form for someone.
  if (request.headers.get('Sec-Fetch-Site') !== 'same-origin') {
    return html(messagePage('That didn’t work', 'The name has to be sent from the form on this site.'), 403);
  }
  if (!(Number(request.headers.get('Content-Length') ?? Infinity) <= MAX_BODY_BYTES)) {
    return formAgain('That’s too long to be a company name.', 413);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return formAgain('The form didn’t arrive properly. Please try again.', 400);
  }

  const thanks = new Response(null, { status: 303, headers: { Location: '/company/thanks', 'Cache-Control': 'no-store' } });
  // People can't see this box, so only a bot fills it in.
  if (form.get('leave_empty')) return thanks;

  const name = tidy(form.get('company'));
  const problem = findProblem(name);
  if (problem) return formAgain(problem, 400, name);

  const check = await checkVisitor(form.get('cf-turnstile-response'), new URL(request.url).hostname, env);
  if (check === 'failed') return formAgain('We couldn’t confirm that you’re a person. Wait for the check to finish, then send the name again.', 403, name);
  if (check === 'unavailable') return formAgain('The check that you’re a person isn’t working. Please try again later.', 503, name);

  try {
    const [, added] = await env.DB.batch([env.DB.prepare(createTable), env.DB.prepare(addName).bind(name)]);
    if (!added?.results.length) return formAgain('No more names can be recorded today. Please try again tomorrow.', 429, name);
  } catch {
    // The error could contain the name, so it isn't logged.
    console.error('Could not save a company name');
    return formAgain('The name couldn’t be saved. Please try again later.', 503, name);
  }
  return thanks;
}

/** Asks Cloudflare whether Turnstile's token is real. Without a clear yes, nothing is saved. */
async function checkVisitor(token: unknown, hostname: string, env: Env): Promise<'passed' | 'failed' | 'unavailable'> {
  if (!env.TURNSTILE_SECRET_KEY) {
    console.error('TURNSTILE_SECRET_KEY is not set');
    return 'unavailable';
  }
  if (typeof token !== 'string' || !token) return 'failed';
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET_KEY, response: token }),
      signal: AbortSignal.timeout(10_000),
    });
    const result = await response.json() as { success?: boolean; hostname?: string; action?: string; 'error-codes'?: string[] };
    if (result.success) return result.hostname === hostname && result.action === turnstileAction ? 'passed' : 'failed';
    const codes = result['error-codes'] ?? [];
    // Anything else is a fault in the setup or at Cloudflare, not with the visitor.
    if (codes.some((code) => code === 'invalid-input-response' || code === 'timeout-or-duplicate')) return 'failed';
    console.error('Turnstile could not check a visitor', codes);
  } catch {
    console.error('Turnstile could not be reached');
  }
  return 'unavailable';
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
  // Only the form has Cloudflare's check, so only the form may load it.
  const turnstile = body.includes('class="check cf-turnstile"')
    ? 'script-src https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; ' : '';
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      // No scripts except Cloudflare's check, and the form can only be sent to this site.
      'Content-Security-Policy': `default-src 'none'; ${turnstile}style-src 'unsafe-inline'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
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
