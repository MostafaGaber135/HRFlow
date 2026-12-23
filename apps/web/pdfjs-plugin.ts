// Serves the data files PDF.js asks for (character maps, the standard fonts and the decoders of scanned pages) at
// /pdfjs/: from node_modules while developing, and as files of the build. A browser fetches one only when a PDF needs
// it. The WebAssembly decoders stay out: the Content Security Policy does not allow them, and the plain ones do the job.
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';

const PDFJS_PATH = '/pdfjs/';
const FOLDERS = ['cmaps', 'standard_fonts', 'wasm'] as const;
const LEFT_OUT = /\.wasm$|^quickjs/;

/** "cmaps/78-H.bcmap" → its place on disk, for every file that is served. */
function pdfjsFiles(): Map<string, string> {
  const root = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
  return new Map(
    FOLDERS.flatMap((folder) =>
      readdirSync(join(root, folder))
        .filter((name) => !LEFT_OUT.test(name))
        .map((name) => [`${folder}/${name}`, join(root, folder, name)] as const),
    ),
  );
}

export function pdfjsPlugin(): Plugin {
  const files = pdfjsFiles();
  return {
    name: 'hrflow-pdfjs',
    configureServer(server) {
      server.middlewares.use(PDFJS_PATH, (request, response, next) => {
        const name = (request.url ?? '').replace(/^\//, '').split('?')[0] ?? '';
        const file = files.get(name);
        if (!file) {
          next();
          return;
        }
        response.setHeader(
          'Content-Type',
          name.endsWith('.js') ? 'text/javascript' : 'application/octet-stream',
        );
        response.end(readFileSync(file));
      });
    },
    generateBundle() {
      for (const [name, file] of files)
        this.emitFile({
          type: 'asset',
          fileName: `${PDFJS_PATH.slice(1)}${name}`,
          source: readFileSync(file),
        });
    },
  };
}
