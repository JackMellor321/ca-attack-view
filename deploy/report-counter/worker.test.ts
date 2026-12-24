// @ts-expect-error The project doesn't include Node's types.
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, it, vi } from 'vitest';
import worker, { type Env } from './worker';

/** Runs the Worker's real SQL against a real SQLite database, which is what Cloudflare D1 is built on. */

const address = 'https://attack-view.example.com/report-opened';
const fromPage = { 'Sec-Fetch-Site': 'same-origin', 'Sec-Fetch-Dest': 'image' };
let sqlite: any;
let env: Env;

beforeEach(() => {
  sqlite = new DatabaseSync(':memory:');
  env = {
    DB: {
      prepare: (sql) => ({ run: () => sqlite.prepare(sql).run() }),
      batch: async (statements: any[]) => statements.map((statement) => statement.run()),
    },
  };
});

/** Everything in the database, so a test fails if anything more than the total is ever stored. */
function stored() {
  const tables = sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
  return tables.flatMap(({ name }: { name: string }) => sqlite.prepare(`SELECT * FROM ${name}`).all().map((row: object) => ({ ...row })));
}

function send(options: { url?: string; method?: string; headers?: Record<string, string> } = {}) {
  return worker.fetch(new Request(options.url ?? address, { method: options.method, headers: options.headers ?? fromPage }), env);
}

it('adds one each time, and stores only the total', async () => {
  for (let i = 0; i < 3; i++) {
    const response = await send({ headers: { ...fromPage, 'CF-Connecting-IP': '203.0.113.9', 'User-Agent': 'Mozilla', Cookie: 'id=42' } });
    expect(response.status).toBe(204);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.has('Set-Cookie')).toBe(false);
  }
  expect(stored()).toEqual([{ id: 1, opened: 3 }]);
});

it.each([
  ['an address with something added', { url: `${address}?tenant=contoso` }],
  ['a longer address', { url: `${address}/contoso` }],
  ['another site', { headers: { ...fromPage, 'Sec-Fetch-Site': 'cross-site' } }],
  ['someone opening the address', { headers: { ...fromPage, 'Sec-Fetch-Dest': 'document' } }],
  ['a client that isn’t a browser', { headers: {} }],
  ['anything but a GET', { method: 'POST' }],
])('doesn’t count %s', async (_, options) => {
  await send(options);
  expect(stored()).toEqual([]);
});

it('never shows the visitor an error when the database is down', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  env.DB.batch = async () => { throw new Error('down'); };
  expect((await send()).status).toBe(204);
  log.mockRestore();
});
