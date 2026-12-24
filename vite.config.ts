import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';
import { prerender } from './prerender.ts';

export default defineConfig({
  plugins: [svelte(), prerender()],
  // Keeps fonts and images as files, so the site's security policy can refuse data: URLs.
  build: { assetsInlineLimit: 0 },
  test: { include: ['{src,deploy}/**/*.test.ts'] },
});
