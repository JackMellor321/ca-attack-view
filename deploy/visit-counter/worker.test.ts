import { afterEach, expect, it, vi } from 'vitest';
import worker from './worker';

const page = 'https://attack-view.example.com/';
const browser = { 'Sec-Fetch-Dest': 'document', 'User-Agent': 'Mozilla/5.0' };

async function visit(options: { url?: string; method?: string; headers?: Record<string, string>; origin?: Response; broken?: boolean } = {}) {
  const origin = options.origin ?? new Response('<p>Hi</p>', { headers: { 'Content-Type': 'text/html' } });
  vi.stubGlobal('fetch', vi.fn(async () => origin));
  const writeDataPoint = vi.fn(() => { if (options.broken) throw new Error('down'); });
  const request = new Request(options.url ?? page, { method: options.method, headers: options.headers ?? browser });
  const response = await worker.fetch(request, { VISITS: { writeDataPoint } }, { passThroughOnException: vi.fn() });
  return { response, origin, writeDataPoint };
}

afterEach(() => vi.unstubAllGlobals());

it('counts a page view and returns the page untouched', async () => {
  const { response, origin, writeDataPoint } = await visit();
  expect(response).toBe(origin);
  expect(writeDataPoint).toHaveBeenCalledExactlyOnceWith({ indexes: ['attack-view.example.com'], blobs: ['/', ''], doubles: [1] });
});

it('counts a returning visitor whose copy is still current', async () => {
  const { writeDataPoint } = await visit({ origin: new Response(null, { status: 304 }) });
  expect(writeDataPoint).toHaveBeenCalledOnce();
});

it('keeps only the site name of a referrer, and drops the query string', async () => {
  const headers = { ...browser, Referer: 'https://www.linkedin.com/in/someone?secret=1' };
  const { writeDataPoint } = await visit({ url: `${page}?email=a@b.c`, headers });
  expect(writeDataPoint).toHaveBeenCalledWith(expect.objectContaining({ blobs: ['/', 'www.linkedin.com'] }));
});

it('never records the address, browser or cookies', async () => {
  const headers = { ...browser, 'CF-Connecting-IP': '203.0.113.9', Cookie: 'id=42' };
  const { writeDataPoint } = await visit({ headers });
  const written = JSON.stringify(writeDataPoint.mock.calls);
  for (const secret of ['203.0.113.9', 'Mozilla', '42']) expect(written).not.toContain(secret);
});

it.each([
  ['a script or image', { headers: { ...browser, 'Sec-Fetch-Dest': 'script' } }],
  ['a client that isn’t a browser', { headers: { 'User-Agent': 'curl/8' } }],
  ['a crawler', { headers: { ...browser, 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' } }],
  ['a page loaded in advance', { headers: { ...browser, 'Sec-Purpose': 'prefetch' } }],
  ['a missing page', { origin: new Response('', { status: 404 }) }],
  ['a HEAD request', { method: 'HEAD' }],
])('doesn’t count %s', async (_, options) => {
  expect((await visit(options)).writeDataPoint).not.toHaveBeenCalled();
});

it('still shows the page when counting fails', async () => {
  const { response, origin } = await visit({ broken: true });
  expect(response).toBe(origin);
});

it('copes with a referrer that isn’t an address', async () => {
  const { writeDataPoint } = await visit({ headers: { ...browser, Referer: 'nonsense' } });
  expect(writeDataPoint).toHaveBeenCalledWith(expect.objectContaining({ blobs: ['/', ''] }));
});
