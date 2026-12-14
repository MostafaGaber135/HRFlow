import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { designReferencePlugin } from './design-reference-plugin.ts';

const DEV_SERVER_PORT = 5173;
const API_DEV_TARGET = 'http://localhost:3000';
const DESIGN_ROOT = fileURLToPath(new URL('../../docs/design', import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss(), designReferencePlugin(DESIGN_ROOT)],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: DEV_SERVER_PORT,
    strictPort: true,
    proxy: { '/api': { target: API_DEV_TARGET, changeOrigin: false } },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'e2e/**/*.test.ts'],
  },
});
