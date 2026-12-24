import { svelte } from '@sveltejs/vite-plugin-svelte';
import { createServer, type Plugin } from 'vite';

/**
 * Writes the start page's HTML into index.html during a build. Without it the file is empty
 * until the script runs, and not every search engine or link preview runs scripts.
 */
export function prerender(): Plugin {
  return {
    name: 'prerender',
    apply: 'build',
    async transformIndexHtml(html) {
      const slot = '<div id="app"></div>';
      if (!html.includes(slot)) throw new Error(`index.html must contain ${slot}`);
      const body = await renderStartPage();
      return html.replace(slot, () => `<div id="app">${body}</div>`);
    },
  };
}

async function renderStartPage(): Promise<string> {
  const server = await createServer({
    configFile: false,
    mode: 'production',
    appType: 'custom',
    logLevel: 'error',
    plugins: [svelte()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const { default: App } = await server.ssrLoadModule('/src/App.svelte');
    const { render } = await server.ssrLoadModule('svelte/server');
    return (await render(App)).body;
  } finally {
    await server.close();
  }
}
