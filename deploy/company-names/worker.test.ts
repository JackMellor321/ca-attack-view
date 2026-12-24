// @ts-expect-error The project doesn't include Node's types.
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { type Env } from './worker';

/** Runs the Worker's real SQL against a real SQLite database, which is what Cloudflare D1 is built on. */

const page = 'https://attack-view.example.com/company';
const DAILY_LIMIT = 100;
let sqlite: any;
let env: Env;

beforeEach(() => {
  sqlite = new DatabaseSync(':memory:');
  const prepare = (sql: string, values: unknown[] = []): any => ({
    bind: (...bound: unknown[]) => prepare(sql, bound),
    run: () => ({ results: sqlite.prepare(sql).all(...values) }),
  });
  env = { DB: { prepare, batch: async (statements: any[]) => statements.map((statement) => statement.run()) } };
});

const saved = () => sqlite.prepare('SELECT * FROM companies ORDER BY recorded_on, name').all().map((row: object) => ({ ...row }));
const names = () => saved().map((row: { name: string }) => row.name);
const today = new Date().toISOString().slice(0, 10);

function send(fields: Record<string, string>, headers: Record<string, string> = {}, body = new URLSearchParams(fields).toString()) {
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
/** Creates the table, as the first real name would. */
const start = () => worker.scheduled(null, env);

describe('recording a name', () => {
  it('saves the name and the date, and nothing else', async () => {
    const response = await send({ company: ' Contoso   Ltd ', policies: 'secret' }, { 'CF-Connecting-IP': '203.0.113.9', 'User-Agent': 'Mozilla' });
    expect(response.status).toBe(303);
    expect(response.headers.get('Location')).toBe('/company/thanks');
    expect(saved()).toEqual([{ recorded_on: today, name: 'Contoso Ltd' }]);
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
    await start();
    const response = await send({ company });
    expect(response.status).toBe(400);
    expect(await response.text()).toContain('role="alert"');
    expect(saved()).toEqual([]);
  });

  it('shows hostile text back as plain text', async () => {
    const html = await (await send({ company: '"><script>alert(1)</script>' })).text();
    expect(html).toContain('&#60;script&#62;');
    expect(html).not.toContain('<script');
  });

  it.each([
    ['another site', { 'Sec-Fetch-Site': 'cross-site' }, 403],
    ['a subdomain', { 'Sec-Fetch-Site': 'same-site' }, 403],
    ['a very long body', { 'Content-Length': '5000' }, 413],
    ['a body of a different type', { 'Content-Type': 'application/json' }, 400],
  ])('refuses %s', async (_, headers, status) => {
    await start();
    expect((await send({ company: 'Contoso' }, headers as Record<string, string>)).status).toBe(status);
    expect(saved()).toEqual([]);
  });

  it('refuses a body that doesn’t say how long it is', async () => {
    const request = new Request(page, { method: 'POST', body: 'company=Contoso', headers: { 'Sec-Fetch-Site': 'same-origin' } });
    expect((await worker.fetch(request, env)).status).toBe(413);
  });

  it('thanks a bot that fills in the hidden box, but saves nothing', async () => {
    await start();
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

describe('the pages', () => {
  const get = (url: string, method = 'GET') => worker.fetch(new Request(url, { method }), env);

  it('says no policy data is sent, and allows no scripts', async () => {
    const response = await get(page);
    const html = await response.text();
    expect(html).toContain('No data about your Conditional Access policies is sent');
    expect(html).not.toContain('<script');
    expect(response.headers.get('Content-Security-Policy')).toMatch(/^default-src 'none'; style-src/);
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

it('deletes names after 12 months', async () => {
  await start();
  const add = (age: string) => sqlite.prepare(`INSERT INTO companies VALUES (date('now', ?), ?)`).run(age, age);
  add('-11 months');
  add('-13 months');
  await start();
  expect(names()).toEqual(['-11 months']);
});
