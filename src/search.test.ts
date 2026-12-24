import { render } from 'svelte/server';
import { build, type Rolldown } from 'vite';
import { beforeAll, describe, expect, it } from 'vitest';
import App from './App.svelte';
import { attacks } from './attacks/catalogue';

/** Checks what a search engine gets from the built page without running its script. */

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

  it('has nothing the security policy would block', () => {
    expect(html).not.toMatch(/\sstyle=|<style|\son\w+=/);
    for (const [script] of html.matchAll(/<script[^>]*>/g)) expect(script).toContain('src="/assets/');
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
