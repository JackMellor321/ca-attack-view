import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [svelte()],
  // Keeps fonts and images as files, so the site's security policy can refuse data: URLs.
  build: { assetsInlineLimit: 0 },
  test: { include: ['{src,deploy}/**/*.test.ts'] },
});
