// Vitest setup for the API: loads the repo's .env locally (CI provides real environment variables instead).
import { config as loadDotenv } from 'dotenv';

loadDotenv({ path: ['.env', '../../.env'], quiet: true });
