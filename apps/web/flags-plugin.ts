// Serves the country flags (country-flag-icons, 3:2 SVG) at /flags/EG.svg: from node_modules while developing, and as
// files of the build. No module imports them, so they add nothing to the bundle and the browser fetches only the
// flags on screen.
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';

export const FLAGS_PATH = '/flags/';
const FLAG_NAME = /^[A-Z]{2}\.svg$/;

function flagFolder(): string {
  const require = createRequire(import.meta.url);
  return join(dirname(require.resolve('country-flag-icons/package.json')), '3x2');
}

function flagFiles(folder: string): string[] {
  return readdirSync(folder).filter((name) => FLAG_NAME.test(name));
}

export function flagsPlugin(): Plugin {
  const folder = flagFolder();
  return {
    name: 'hrflow-flags',
    configureServer(server) {
      server.middlewares.use(FLAGS_PATH, (request, response, next) => {
        const name = (request.url ?? '').replace(/^\//, '').split('?')[0] ?? '';
        if (!FLAG_NAME.test(name)) {
          next();
          return;
        }
        response.setHeader('Content-Type', 'image/svg+xml');
        response.setHeader('Cache-Control', 'public, max-age=86400');
        response.end(readFileSync(join(folder, name)));
      });
    },
    generateBundle() {
      for (const name of flagFiles(folder))
        this.emitFile({
          type: 'asset',
          fileName: `${FLAGS_PATH.slice(1)}${name}`,
          source: readFileSync(join(folder, name)),
        });
    },
  };
}
