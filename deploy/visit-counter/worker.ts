/**
 * Counts page views at Cloudflare, so the page itself never has to send anything.
 * It records the site, the page, and the name of the site that linked here. Nothing about the visitor.
 */
interface Env {
  VISITS: { writeDataPoint(point: { indexes: string[]; blobs: string[]; doubles: number[] }): void };
}

export default {
  async fetch(request: Request, env: Env, ctx: { passThroughOnException(): void }): Promise<Response> {
    // If this Worker ever crashes, Cloudflare serves the page without it.
    ctx.passThroughOnException();
    const response = await fetch(request);
    try {
      if (isPageView(request, response)) {
        const { hostname, pathname } = new URL(request.url);
        env.VISITS.writeDataPoint({ indexes: [hostname], blobs: [pathname, referringSite(request)], doubles: [1] });
      }
    } catch (error) {
      console.error('Could not count this visit', error);
    }
    return response;
  },
};

function isPageView({ method, headers }: Request, { status }: Response): boolean {
  return method === 'GET'
    && (status === 200 || status === 304)
    && headers.get('Sec-Fetch-Dest') === 'document'
    && !headers.has('Sec-Purpose')
    && !/bot|crawl|spider|preview|headless/i.test(headers.get('User-Agent') ?? '');
}

function referringSite(request: Request): string {
  const referrer = request.headers.get('Referer') ?? '';
  return URL.canParse(referrer) ? new URL(referrer).hostname : '';
}
