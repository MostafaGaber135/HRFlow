import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC keeps decorator metadata, which NestJS dependency injection needs at test time.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['src/**/*.test.ts', 'tools/**/*.test.ts', 'test/**/*.test.ts', 'prisma/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['./test/support/load-env.ts'],
    /** Integration suites share one Postgres; run files one at a time so timings stay stable. */
    fileParallelism: false,
  },
});
