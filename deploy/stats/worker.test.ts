import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import worker, { type Env } from './worker';

const address = 'https://stats.example.com/';
const signedIn = { access: { aud: 'test' } };
const visits = [
  { day: '2026-12-24', came_from: 'www.linkedin.com', views: '1200' },
  { day: '2026-12-24', came_from: '', views: 3 },
  { day: '2026-12-23', came_from: 'www.linkedin.com', views: 4 },
];
let env: Env;
let fetched: { url: string; init?: RequestInit }[];
let answers: { main: () => Response; visits: () => Response };

const database = (results: unknown[]) => ({ prepare: vi.fn(() => ({ all: async () => ({ results }) })) });
const broken = (message: string) => ({ prepare: () => ({ all: async () => { throw new Error(message); } }) });

beforeEach(() => {
  env = {
    REPORTS: database([{ opened: 17 }]),
    COMPANIES: database([{ day: '2026-12-24', name: 'Contoso' }]),
    ACCOUNT_ID: 'account',
    ANALYTICS_TOKEN: 'secret-token',
  };
  answers = { main: () => Response.json({ views: {}, total: 29 }), visits: () => Response.json({ data: visits }) };
  fetched = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    fetched.push({ url, init });
    return url.includes('api.cloudflare.com') ? answers.visits() : answers.main();
  });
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
  expect(fetched).toEqual([]);
  expect(env.COMPANIES.prepare).not.toHaveBeenCalled();
  expect(env.REPORTS.prepare).not.toHaveBeenCalled();
});

it('shows every number together', async () => {
  const { response, html } = await open();
  expect(response.status).toBe(200);
  expect(response.headers.get('Cache-Control')).toContain('no-store');
  expect(html).toContain('<dt>Main site and blog views</dt><dd>29</dd>');
  expect(html).toContain('<dt>Attack View visits</dt><dd>1,207</dd>');
  expect(html).toContain('<dt>Reports opened</dt><dd>17</dd>');
  expect(html).toContain('<dt>Company names</dt><dd>1</dd>');
  expect(html).toContain('<td>Contoso</td><td>24 Dec 2026</td>');
  expect(html).toContain('<td>24 Dec 2026</td><td>1,203</td>');
  expect(html).toContain('<td>www.linkedin.com</td><td>1,204</td>');
});

it('sends the token to Cloudflare only, and never puts it in the page', async () => {
  const { html } = await open();
  expect(html).not.toContain('secret-token');
  for (const { url, init } of fetched) {
    expect(JSON.stringify(init ?? {}).includes('secret-token')).toBe(url.startsWith('https://api.cloudflare.com/'));
  }
});

it('escapes names and site names', async () => {
  env.COMPANIES = database([{ day: '2026-12-24', name: '<img src=x onerror=alert(1)>' }]);
  answers.visits = () => Response.json({ data: [{ day: '2026-12-24', came_from: '<b>evil', views: 1 }] });
  const { html } = await open();
  expect(html).not.toMatch(/<img|<b>/);
  expect(html).toContain('&#60;img');
});

it('still shows the rest when some can’t be read, and doesn’t call them zero', async () => {
  env.COMPANIES = broken('down');
  answers.main = () => new Response('Challenge', { status: 403 });
  answers.visits = () => new Response('No', { status: 401 });
  const { response, html } = await open();
  expect(response.status).toBe(200);
  expect(html.match(/Not available/g)).toHaveLength(3);
  expect(html).toContain('<dd>17</dd>');
});

it('treats a counter that has never saved anything as empty', async () => {
  env.REPORTS = broken('D1_ERROR: no such table: reports');
  env.COMPANIES = broken('D1_ERROR: no such table: companies');
  const { html } = await open();
  expect(html).toContain('<dt>Reports opened</dt><dd>0</dd>');
  expect(html).toContain('No names yet.');
});

it('says so when the token isn’t set up', async () => {
  delete env.ANALYTICS_TOKEN;
  const { html } = await open();
  expect(html).toContain('isn’t set up yet');
  expect(fetched.map(({ url }) => url)).toEqual(['https://www.mellorsec.co.uk/api/views']);
});

it('has one page, and only reads', async () => {
  expect((await open(signedIn, `${address}other`)).response.status).toBe(404);
  expect((await open(signedIn, address, { method: 'POST' })).response.status).toBe(405);
});
