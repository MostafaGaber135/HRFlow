// Builds the API on Vercel (vercel.json). Only a Production build then brings the demo's database up to date, with
// `migrate deploy`; previews and Dependabot branches never reach a database (docs/FREE-DEMO.md).
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const BUILD = 'pnpm run build';
const MIGRATE = 'pnpm run db:deploy';
const NEEDED_TO_MIGRATE = 'DATABASE_URL_UNPOOLED';

/** What to run, in order. Throws before anything is built when Production has no address for its migrations. */
export function commandsFor(source: NodeJS.ProcessEnv): string[] {
  if (source.VERCEL_ENV !== 'production') return [BUILD];
  if (!source[NEEDED_TO_MIGRATE])
    throw new Error(`${NEEDED_TO_MIGRATE} is missing in Vercel's Production environment`);
  return [BUILD, MIGRATE];
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const commands = commandsFor(process.env);
  if (!commands.includes(MIGRATE)) console.warn('Not Production: the database is left alone.');
  for (const command of commands) execSync(command, { stdio: 'inherit' });
}
