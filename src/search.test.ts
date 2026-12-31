// @ts-expect-error The project doesn't install Node's types.
import { existsSync, readFileSync } from 'node:fs';
import { render } from 'svelte/server';
import { build, type Rolldown } from 'vite';
import { beforeAll, describe, expect, it } from 'vitest';
import App from './App.svelte';
import { attacks } from './attacks/catalogue';

/** Checks what search engines and link previews get from the built page without running its script. */

const address = 'https://attack-view.mellorsec.co.uk/';
let html = '';

beforeAll(async () => {
  const { output } = (await build({ logLevel: 'error', build: { write: false } })) as Rolldown.RolldownOutput;
  const page = output.find(({ fileName }) => fileName === 'index.html');
  if (page?.type !== 'asset') throw new Error('The build made no index.html');
  html = String(page.source);
}, 60_000);

const files = import.meta.glob<string>('/public/*.{txt,xml}', { query: '?raw', import: 'default', eager: true });

describe('the built page', () => {
  it('has the heading and every attack in its HTML', () => {
    expect(html).toMatch(/<h1[^>]*>Which attacks get past your Conditional Access policies\?<\/h1>/);
    for (const { name, how } of attacks) {
      expect(html).toContain(name);
      expect(html).toContain(how);
    }
  });

  it('has one title, the same one the app sets', () => {
    const titles = html.match(/<title>.*?<\/title>/g);
    expect(titles).toHaveLength(1);
    expect(render(App).head).toContain(titles![0]);
  });

  it('gives its own address and doesn’t ask to be left out', () => {
    expect(html).toContain(`<link rel="canonical" href="${address}"`);
    expect(html).not.toContain('noindex');
  });

  it('has a picture for shared links, at the size it says', () => {
    const tag = (name: string) => html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`))?.[1];
    const picture = tag('og:image') ?? '';
    expect(picture.startsWith(address)).toBe(true);
    const file = `public/${picture.slice(address.length)}`;
    expect(existsSync(file)).toBe(true);
    const png = readFileSync(file);
    // A PNG gives its width and height at bytes 16 and 20.
    expect([png.readUInt32BE(16), png.readUInt32BE(20)].map(String)).toEqual([tag('og:image:width'), tag('og:image:height')]);
    expect(tag('og:image:alt')).toBeTruthy();
    expect(tag('twitter:card')).toBe('summary_large_image');
  });

  it('has nothing the security policy would block', () => {
    expect(html).not.toMatch(/\sstyle=|<style|\son\w+=/);
    for (const [script] of html.matchAll(/<script[^>]*>/g)) {
      // Browsers never run JSON-LD, so the policy doesn't apply to it.
      if (script !== '<script type="application/ld+json">') expect(script).toContain('src="/assets/');
    }
  });

  it('tells search engines the site’s name', () => {
    const data = JSON.parse(html.match(/<script type="application\/ld\+json">([^<]*)<\/script>/)?.[1] ?? '{}');
    expect(data).toMatchObject({ '@type': 'WebSite', name: 'CA Attack View', url: address });
  });

  it('has icons that aren’t SVG, which Google and Bing don’t list as a format they accept', () => {
    for (const [name, size] of [['favicon-192.png', 192], ['apple-touch-icon.png', 180]] as const) {
      expect(html).toContain(`href="/${name}"`);
      const png = readFileSync(`public/${name}`);
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size]);
    }
    expect(html).toContain('href="/favicon.ico"');
    const ico = readFileSync('public/favicon.ico');
    // An ICO file starts 0, 1, then the number of sizes. Each size's width is the first of its 16 bytes.
    expect([ico.readUInt16LE(0), ico.readUInt16LE(2)]).toEqual([0, 1]);
    const widths = Array.from({ length: ico.readUInt16LE(4) }, (_, i) => ico[6 + i * 16]);
    expect(widths).toContain(48);
  });
});

describe('the files for search engines', () => {
  it('lets them in and points to the sitemap', () => {
    const robots = files['/public/robots.txt'];
    expect(robots).toContain('Allow: /');
    expect(robots).not.toContain('Disallow');
    expect(robots).toContain(`Sitemap: ${address}sitemap.xml`);
    expect(files['/public/sitemap.xml']).toContain(`<loc>${address}</loc>`);
  });
});
