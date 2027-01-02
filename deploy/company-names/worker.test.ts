// @ts-expect-error The project doesn't include Node's types.
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { type Env } from './worker';

/** Runs the Worker's real SQL against a real SQLite database, which is what Cloudflare D1 is built on. */

const page = 'https://attack-view.example.com/company';
const DAILY_LIMIT = 100;
/** The longest token Turnstile can send. */
const goodToken = 'a'.repeat(2048);
let sqlite: any;
let env: Env;
/** Stands in for Cloudflare's siteverify, answering as its docs describe. */
let siteverify: ReturnType<typeof vi.fn<(url: string, init: RequestInit) => Promise<Response>>>;
const passed = { success: true, hostname: 'attack-view.example.com', action: 'company-name', 'error-codes': [] };

beforeEach(() => {
  sqlite = new DatabaseSync(':memory:');
  const prepare = (sql: string, values: unknown[] = []): any => ({
    bind: (...bound: unknown[]) => prepare(sql, bound),
    run: () => ({ results: sqlite.prepare(sql).all(...values) }),
  });
  env = {
    DB: { prepare, batch: async (statements: any[]) => statements.map((statement) => statement.run()) },
    TURNSTILE_SITE_KEY: 'test-site-key',
    TURNSTILE_SECRET_KEY: 'test-secret-key',
  };
  siteverify = vi.fn(async (_url, init) => {
    const { secret, response } = JSON.parse(String(init.body));
    return Response.json(secret === 'test-secret-key' && response === goodToken
      ? passed : { success: false, 'error-codes': ['invalid-input-response'] });
  });
  vi.stubGlobal('fetch', siteverify);
});
afterEach(() => vi.unstubAllGlobals());

/** The first name creates the table, so no table means nothing was saved. */
const saved = () => (sqlite.prepare("SELECT 1 FROM sqlite_master WHERE name = 'companies'").get()
  ? sqlite.prepare('SELECT * FROM companies ORDER BY recorded_on, name').all() : [])
  .map((row: object) => ({ ...row }));
const names = () => saved().map((row: { name: string }) => row.name);
const today = new Date().toISOString().slice(0, 10);

function send(fields: Record<string, string>, headers: Record<string, string> = {}) {
  const body = new URLSearchParams({ 'cf-turnstile-response': goodToken, ...fields }).toString();
  return worker.fetch(new Request(page, {
    method: 'POST',
    body,
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Content-Length': String(body.length),
      'Sec-Fetch-Site': 'same-origin',
      ...headers,
    },
  }), env);
}

describe('recording a name', () => {
  it('saves the name and the date, and nothing else', async () => {
    const response = await send({ company: ' Contoso   Ltd ', policies: 'secret' }, { 'CF-Connecting-IP': '203.0.113.9', 'User-Agent': 'Mozilla' });
    expect(response.status).toBe(303);
    expect(response.headers.get('Location')).toBe('/company/thanks');
    expect(saved()).toEqual([{ recorded_on: today, name: 'Contoso Ltd' }]);
  });

  it('accepts the longest name with the longest token', async () => {
    const company = '株'.repeat(100);
    expect((await send({ company })).status).toBe(303);
    expect(names()).toEqual([company]);
  });

  it('saves a name once a day, whatever its capitals', async () => {
    await send({ company: 'Contoso' });
    expect((await send({ company: 'CONTOSO' })).status).toBe(303);
    expect(names()).toEqual(['Contoso']);
  });

  it('keeps SQL and HTML in a name as plain text', async () => {
    const name = `Bobby'); DROP TABLE companies;-- <b>`;
    await send({ company: name });
    expect(names()).toEqual([name]);
  });

  it('removes characters that hide or reverse text', async () => {
    await send({ company: 'Con\u202Eto\u200Bso\u0000' });
    expect(names()).toEqual(['Contoso']);
  });

  it.each(['株式会社', 'Žluťoučký & Sons', '3M', 'Booking.com'])('accepts %s', async (company) => {
    await send({ company });
    expect(names()).toEqual([company]);
  });
});

describe('refusing a name', () => {
  it.each([
    ['nothing', ''],
    ['only spaces', '   '],
    ['over 100 characters', 'a'.repeat(101)],
    ['a spreadsheet formula', '=HYPERLINK("x")'],
    ['a web address', 'Buy at https://spam.example'],
    ['an email address', 'jo@contoso.com'],
  ])('refuses %s', async (_, company) => {
    const response = await send({ company });
    expect(response.status).toBe(400);
    expect(await response.text()).toContain('role="alert"');
    expect(saved()).toEqual([]);
  });

  it('shows hostile text back as plain text', async () => {
    const html = await (await send({ company: '"><script>alert(1)</script>' })).text();
    expect(html).toContain('&#60;script&#62;');
    expect(html).not.toContain('<script>');
  });

  it.each([
    ['another site', { 'Sec-Fetch-Site': 'cross-site' }, 403],
    ['a subdomain', { 'Sec-Fetch-Site': 'same-site' }, 403],
    ['a very long body', { 'Content-Length': '5000' }, 413],
    ['a body of a different type', { 'Content-Type': 'application/json' }, 400],
  ])('refuses %s', async (_, headers, status) => {
    expect((await send({ company: 'Contoso' }, headers as Record<string, string>)).status).toBe(status);
    expect(saved()).toEqual([]);
  });

  it('refuses a body that doesn’t say how long it is', async () => {
    const request = new Request(page, { method: 'POST', body: 'company=Contoso', headers: { 'Sec-Fetch-Site': 'same-origin' } });
    expect((await worker.fetch(request, env)).status).toBe(413);
  });

  it('thanks a bot that fills in the hidden box, but saves nothing', async () => {
    expect((await send({ company: 'Contoso', leave_empty: 'x' })).status).toBe(303);
    expect(saved()).toEqual([]);
  });

  it('stops at the daily limit, and says so', async () => {
    for (let i = 0; i < DAILY_LIMIT; i++) await send({ company: `Company ${i}` });
    expect((await send({ company: 'One more' })).status).toBe(429);
    expect(saved()).toHaveLength(DAILY_LIMIT);
  });

  it('never claims to have saved a name when the database is down', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    env.DB.batch = async () => { throw new Error('Contoso'); };
    expect((await send({ company: 'Contoso' })).status).toBe(503);
    expect(JSON.stringify(log.mock.calls)).not.toContain('Contoso');
    log.mockRestore();
  });
});

describe('the human check', () => {
  const answer = (body: object, status = 200) => siteverify.mockImplementation(async () => Response.json(body, { status }));

  it('asks Cloudflare about the token, and sends it nothing about the name or visitor', async () => {
    await send({ company: 'Contoso' }, { 'CF-Connecting-IP': '203.0.113.9' });
    expect(siteverify).toHaveBeenCalledOnce();
    const [url, init] = siteverify.mock.calls[0]!;
    expect(url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
    expect(JSON.parse(String(init.body))).toEqual({ secret: 'test-secret-key', response: goodToken });
  });

  it.each([
    ['is missing', ''],
    ['is made up', 'XXXX.DUMMY.TOKEN.XXXX'],
  ])('saves nothing when the token %s, and keeps what was typed', async (_, token) => {
    const response = await send({ company: 'Contoso', 'cf-turnstile-response': token });
    expect(response.status).toBe(403);
    const html = await response.text();
    expect(html).toContain('role="alert"');
    expect(html).toContain('value="Contoso"');
    expect(saved()).toEqual([]);
  });

  it.each([
    ['another site', { ...passed, hostname: 'www.example.com' }],
    ['another form', { ...passed, action: 'contact' }],
    ['a test key, which has no action', { success: true, hostname: 'example.com', 'error-codes': [] }],
  ])('refuses a token from %s', async (_, body) => {
    answer(body);
    expect((await send({ company: 'Contoso' })).status).toBe(403);
    expect(saved()).toEqual([]);
  });

  it.each([
    ['can’t be reached', () => siteverify.mockRejectedValue(new Error('down'))],
    ['answers with something else', () => siteverify.mockImplementation(async () => new Response('<html>', { status: 502 }))],
    ['has a problem of its own', () => answer({ success: false, 'error-codes': ['internal-error'] })],
    ['doesn’t accept the secret key', () => answer({ success: false, 'error-codes': ['invalid-input-secret'] }, 400)],
    ['has no secret key to use', () => { env.TURNSTILE_SECRET_KEY = undefined; }],
  ])('saves nothing and doesn’t blame the visitor when the check %s', async (_, breakIt) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    breakIt();
    expect((await send({ company: 'Contoso' })).status).toBe(503);
    expect(saved()).toEqual([]);
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/Contoso|test-secret-key/);
    log.mockRestore();
  });

  it('doesn’t use up the check on a name that will be refused', async () => {
    await send({ company: '' });
    expect(siteverify).not.toHaveBeenCalled();
  });
});

describe('the pages', () => {
  const get = (url: string, method = 'GET') => worker.fetch(new Request(url, { method }), env);

  it('says what’s sent and how it’s used', async () => {
    const response = await get(page);
    const html = await response.text();
    expect(html).toContain('No data about your Conditional Access policies is sent');
    expect(html).toContain('may be used for marketing');
    expect(html).toContain('You can object at any time');
    expect(html).toContain('Cloudflare Turnstile');
  });

  it('allows only Cloudflare’s check to run on the form, and no scripts on other pages', async () => {
    const form = await get(page);
    const html = await form.text();
    expect(html.match(/<script[^>]*>/g)).toEqual(['<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer>']);
    expect(html).toContain('data-sitekey="test-site-key"');
    expect(html).not.toContain('test-secret-key');
    const policy = form.headers.get('Content-Security-Policy');
    expect(policy).toMatch(/^default-src 'none'; /);
    expect(policy).toContain('script-src https://challenges.cloudflare.com;');
    expect(policy).toContain('frame-src https://challenges.cloudflare.com;');

    const thanks = await get(`${page}/thanks`);
    expect(await thanks.text()).not.toContain('<script');
    expect(thanks.headers.get('Content-Security-Policy')).not.toContain('cloudflare.com');
  });

  it('never shows the list', async () => {
    await send({ company: 'Contoso' });
    for (const path of ['', '/', '/thanks', '/list', '/names', '?list']) {
      expect(await (await get(page + path)).text()).not.toContain('Contoso');
    }
  });

  it('answers anything else with an error', async () => {
    expect((await get(`${page}-list`)).status).toBe(404);
    expect((await get(page, 'DELETE')).status).toBe(405);
  });
});
