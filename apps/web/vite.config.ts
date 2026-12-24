import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { designReferencePlugin } from './design-reference-plugin.ts';
import { flagsPlugin } from './flags-plugin.ts';
import { pdfjsPlugin } from './pdfjs-plugin.ts';
import { splashPlugin } from './splash-plugin.ts';
import { securityHeaders } from './security-headers.ts';

/** DEV_SERVER_PORT moves it, for a second working copy next to a running one. */
const DEV_SERVER_PORT = Number(process.env.DEV_SERVER_PORT ?? 5173);
/** Another API for the /api proxy, e.g. the end-to-end tests' own server. */
const API_TARGET = process.env.API_PROXY_TARGET ?? 'http://localhost:3000';
const DESIGN_ROOT = fileURLToPath(new URL('../../docs/design', import.meta.url));

/** Libraries that change rarely get files of their own, so a new release of the app does not download them again. */
const LIBRARY_CHUNKS = [
  { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
  { name: 'tanstack', test: /node_modules[\\/]@tanstack[\\/]/ },
  // With its setup, so that no schema in another file is created before it.
  { name: 'zod', test: /node_modules[\\/]zod[\\/]|zod-without-eval/ },
  { name: 'i18n', test: /node_modules[\\/](i18next|react-i18next)[\\/]/ },
];

const FONT_FILE = /\.woff2?$/;

export default defineConfig({
  build: {
    // Fonts stay files: the Content Security Policy does not allow them inside the style sheet.
    assetsInlineLimit: (file) => (FONT_FILE.test(file) ? false : undefined),
    rolldownOptions: { output: { codeSplitting: { groups: LIBRARY_CHUNKS } } },
  },
  plugins: [
    react(),
    tailwindcss(),
    designReferencePlugin(DESIGN_ROOT),
    splashPlugin(),
    flagsPlugin(),
    pdfjsPlugin(),
  ],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: DEV_SERVER_PORT,
    strictPort: true,
    proxy: { '/api': { target: API_TARGET, changeOrigin: false } },
  },
  preview: { headers: securityHeaders() },
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: ['*.test.ts', 'src/**/*.test.{ts,tsx}', 'e2e/**/*.test.ts'],
  },
});
