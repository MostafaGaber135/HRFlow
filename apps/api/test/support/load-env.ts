// Vitest setup for the API: loads the repo's .env locally (CI provides real environment variables instead).
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { config as loadDotenv } from 'dotenv';

loadDotenv({ path: ['.env', '../../.env'], quiet: true });
/** Uploads made by tests go to the temp folder, never into the developer's own uploads. */
process.env.UPLOAD_DIR = join(tmpdir(), 'hrflow-test-uploads');
/** Timers would run jobs for every company in the shared database; tests start single tasks themselves. */
process.env.JOBS_ENABLED = 'false';
