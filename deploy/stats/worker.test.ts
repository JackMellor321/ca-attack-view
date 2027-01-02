// @ts-expect-error The project doesn't include Node's types.
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import worker, { type Env } from './worker';

const address = 'https://stats.example.com/';
const signedIn = { access: { aud: 'test' } };
const visits = [
  ['2026-12-24', 'www.linkedin.com', 1200],
  ['2026-12-24', '', 3],
  ['2026-12-23', 'www.linkedin.com', 4],
];
let env: Env;
let mainSite: () => Response;

const database = (results: unknown[]) => ({ prepare: vi.fn(() => ({ all: async () => ({ results }) })) });
/** Real SQLite, so the adding up is tested too. */
function visitsDatabase(rows: unknown[][]) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('CREATE TABLE visits (day TEXT, came_from TEXT, views INTEGER)');
  for (const row of rows) sqlite.prepare('INSERT INTO visits VALUES (?, ?, ?)').run(...row);
  return { prepare: vi.fn((sql: string) => ({ all: async () => ({ results: sqlite.prepare(sql).all() }) })) };
}
const broken = (message: string) => ({ prepare: () => ({ all: async () => { throw new Error(message); } }) });

beforeEach(() => {
  env = {
    VISITS: visitsDatabase(visits),
    WAY_IN_VISITS: visitsDatabase([['2027-01-02', 'another mellorsec.co.uk site', 41]]),
    REPORTS: database([{ opened: 17 }]),
    COMPANIES: database([{ day: '2026-12-24', name: 'Contoso' }]),
  };
  mainSite = () => Response.json({ views: {}, total: 29 });
  vi.stubGlobal('fetch', vi.fn(async () => mainSite()));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function open(ctx: object = signedIn, url = address, options?: RequestInit) {
  const response = await worker.fetch(new Request(url, options), env, ctx);
  return { response, html: await response.text() };
}

it.each([address, `${address}anything`])('shows nothing and reads nothing without a sign-in: %s', async (url) => {
  const forged = { headers: { 'Cf-Access-Jwt-Assertion': 'made-up', 'Cf-Access-Authenticated-User-Email': 'someone@example.com' } };
  const { response, html } = await open({}, url, forged);
  expect(response.status).toBe(403);
  expect(html).toBe('Sign-in needed.');
  for (const read of [fetch, env.VISITS.prepare, env.WAY_IN_VISITS.prepare, env.REPORTS.prepare, env.COMPANIES.prepare]) expect(read).not.toHaveBeenCalled();
});

it('shows every number together', async () => {
  const { response, html } = await open();
  expect(response.status).toBe(200);
  expect(response.headers.get('Cache-Control')).toContain('no-store');
  expect(html).toContain('<dt>Main site and blog views</dt><dd>29</dd>');
  expect(html).toContain('<dt>Attack View visits</dt><dd>1,207</dd>');
  expect(html).toContain('<dt>Way In visits</dt><dd>41</dd>');
  expect(html).toContain('<td>2 Jan 2027</td><td>41</td>');
  expect(html).toContain('<td>another mellorsec.co.uk site</td><td>41</td>');
  expect(html).toContain('<dt>Reports opened</dt><dd>17</dd>');
  expect(html).toContain('<dt>Company names</dt><dd>1</dd>');
  expect(html).toContain('<td>Contoso</td><td>24 Dec 2026</td>');
  expect(html).toContain('<td>24 Dec 2026</td><td>1,203</td>');
  expect(html).toContain('<td>www.linkedin.com</td><td>1,204</td>');
});

it('escapes names and site names', async () => {
  env.COMPANIES = database([{ day: '2026-12-24', name: '<img src=x onerror=alert(1)>' }]);
  env.VISITS = visitsDatabase([['2026-12-24', '<b>evil', 1]]);
  const { html } = await open();
  expect(html).not.toMatch(/<img|<b>/);
  expect(html).toContain('&#60;img');
});

it('still shows the rest when some can’t be read, and doesn’t call them zero', async () => {
  env.COMPANIES = broken('down');
  mainSite = () => new Response('Challenge', { status: 403 });
  env.VISITS = broken('down');
  const { response, html } = await open();
  expect(response.status).toBe(200);
  expect(html.match(/Not available/g)).toHaveLength(3);
  expect(html).toContain('<dd>17</dd>');
});

it('treats a counter that has never saved anything as empty', async () => {
  env.VISITS = broken('D1_ERROR: no such table: visits');
  env.WAY_IN_VISITS = broken('D1_ERROR: no such table: visits');
  env.REPORTS = broken('D1_ERROR: no such table: reports');
  env.COMPANIES = broken('D1_ERROR: no such table: companies');
  const { html } = await open();
  expect(html).toContain('<dt>Reports opened</dt><dd>0</dd>');
  expect(html).toContain('<dt>Attack View visits</dt><dd>0</dd>');
  expect(html).toContain('<dt>Way In visits</dt><dd>0</dd>');
  expect(html).toContain('No names yet.');
});

it('has one page, and only reads', async () => {
  expect((await open(signedIn, `${address}other`)).response.status).toBe(404);
  expect((await open(signedIn, address, { method: 'POST' })).response.status).toBe(405);
});
