// The API's other entry point, for a host that starts it anew for every visitor: Node keeps the compiled code in
// dist/compile-cache, which takes a third off the start on a slow processor. `node dist/fast-start.js --warm-up` fills
// the cache after a build, without starting anything; `node dist/fast-start.js` then starts main.js with it.
import { enableCompileCache, flushCompileCache } from 'node:module';
import { fileURLToPath } from 'node:url';

enableCompileCache(fileURLToPath(new URL('./compile-cache', import.meta.url)));

if (process.argv.includes('--warm-up')) {
  await import('./app.module.js');
  await import('./security/configure-app.js');
  flushCompileCache();
  // Loading alone opens no connection; whatever a library left running does not matter any more.
  process.exit(0);
}
await import('./main.js');
