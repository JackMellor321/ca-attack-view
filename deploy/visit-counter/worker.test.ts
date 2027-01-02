// @ts-expect-error The project doesn't include Node's types.
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import worker, { type Env } from './worker';

/** Runs the Worker's real SQL against a real SQLite database, which is what Cloudflare D1 is built on. */

const page = 'https://attack-view.example.com/';
const browser = { 'Sec-Fetch-Dest': 'document', 'User-Agent': 'Mozilla/5.0' };
let sqlite: any;
let env: Env;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-24T12:00:00Z'), toFake: ['Date'] });
  sqlite = new DatabaseSync(':memory:');
  // SQLite uses the computer's own clock, so the tests give it theirs.
  sqlite.function('date', (_now: string) => new Date().toISOString().slice(0, 10));
  const statement = (sql: string, values: unknown[] = []): any => ({
    bind: (...bound: unknown[]) => statement(sql, bound),
    run: () => sqlite.prepare(sql).run(...values),
  });
  env = { DB: { prepare: statement, batch: async (statements: any[]) => statements.map((each) => each.run()) } };
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Everything in the database, so a test fails if anything more than the totals is ever stored. */
function stored() {
  const tables = sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
  return tables.flatMap(({ name }: { name: string }) => sqlite.prepare(`SELECT * FROM ${name}`).all().map((row: object) => ({ ...row })));
}

async function visit(options: { url?: string; method?: string; headers?: Record<string, string>; origin?: Response } = {}) {
  const origin = options.origin ?? new Response('<p>Hi</p>', { headers: { 'Content-Type': 'text/html' } });
  vi.stubGlobal('fetch', vi.fn(async () => origin));
  const saving: Promise<unknown>[] = [];
  const request = new Request(options.url ?? page, { method: options.method, headers: options.headers ?? browser });
  const response = await worker.fetch(request, env, { passThroughOnException: vi.fn(), waitUntil: (promise) => { saving.push(promise); } });
  await Promise.all(saving);
  return { response, origin };
}

const from = (site: string) => ({ headers: { ...browser, Referer: `https://${site}/` } });

it('counts a page view and returns the page untouched', async () => {
  const { response, origin } = await visit();
  expect(response).toBe(origin);
  expect(stored()).toEqual([{ day: '2026-12-24', came_from: '', views: 1 }]);
});

it('keeps a total for each day and site', async () => {
  await visit(from('www.linkedin.com'));
  await visit(from('www.linkedin.com'));
  await visit(from('www.google.com'));
  vi.setSystemTime(new Date('2026-12-25T00:00:01Z'));
  await visit(from('www.linkedin.com'));
  expect(stored()).toEqual([
    { day: '2026-12-24', came_from: 'www.linkedin.com', views: 2 },
    { day: '2026-12-24', came_from: 'www.google.com', views: 1 },
    { day: '2026-12-25', came_from: 'www.linkedin.com', views: 1 },
  ]);
});

it('says when a link was on a sister site that hides its address', async () => {
  await visit({ headers: { ...browser, 'Sec-Fetch-Site': 'same-site' } });
  expect(stored()).toEqual([{ day: '2026-12-24', came_from: 'another mellorsec.co.uk site', views: 1 }]);
});

it('counts moving between pages only on a site that wants every page view', async () => {
  const moving = { headers: { ...browser, 'Sec-Fetch-Site': 'same-origin' } };
  await visit(moving);
  expect(stored()).toHaveLength(1);
  env.ARRIVALS_ONLY = 'yes';
  await visit(moving);
  expect(stored()).toEqual([{ day: '2026-12-24', came_from: '', views: 1 }]);
  await visit({ headers: { ...browser, 'Sec-Fetch-Site': 'none' } });
  expect(stored()).toEqual([{ day: '2026-12-24', came_from: '', views: 2 }]);
});

it('counts a returning visitor whose copy is still current', async () => {
  await visit({ origin: new Response(null, { status: 304 }) });
  expect(stored()).toHaveLength(1);
});

it('keeps only the site name of a referrer, and never the address, browser or cookies', async () => {
  const headers = { ...browser, Referer: 'https://www.linkedin.com/in/someone?secret=1', 'CF-Connecting-IP': '203.0.113.9', Cookie: 'id=42' };
  await visit({ url: `${page}?email=a@b.c`, headers });
  expect(stored()).toEqual([{ day: '2026-12-24', came_from: 'www.linkedin.com', views: 1 }]);
});

it('groups new sites together once a day has too many, and still counts every visit', async () => {
  for (let i = 0; i < 205; i++) await visit(from(`site${i}.example.com`));
  await visit(from('site0.example.com'));
  const rows = stored();
  expect(rows).toHaveLength(201);
  expect(rows).toContainEqual({ day: '2026-12-24', came_from: 'other sites', views: 5 });
  expect(rows).toContainEqual({ day: '2026-12-24', came_from: 'site0.example.com', views: 2 });
});

it.each([
  ['a script or image', { headers: { ...browser, 'Sec-Fetch-Dest': 'script' } }],
  ['a client that isn’t a browser', { headers: { 'User-Agent': 'curl/8' } }],
  ['a crawler', { headers: { ...browser, 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' } }],
  ['a page loaded in advance', { headers: { ...browser, 'Sec-Purpose': 'prefetch' } }],
  ['a missing page', { origin: new Response('', { status: 404 }) }],
  ['a HEAD request', { method: 'HEAD' }],
])('doesn’t count %s', async (_, options) => {
  await visit(options);
  expect(stored()).toEqual([]);
});

it('still shows the page when counting fails', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  env.DB.batch = async () => { throw new Error('down'); };
  const { response, origin } = await visit();
  expect(response).toBe(origin);
});

it('copes with a referrer that isn’t an address', async () => {
  await visit({ headers: { ...browser, Referer: 'nonsense' } });
  expect(stored()).toEqual([{ day: '2026-12-24', came_from: '', views: 1 }]);
});
