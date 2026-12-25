// Prisma CLI configuration: schema location, migrations folder, seed command and database URL.
// The URL comes only from the environment; see .env.example at the repo root. A host whose DATABASE_URL goes through a
// connection pooler gives the direct address as DATABASE_URL_UNPOOLED (docs/FREE-DEMO.md): migrations need it.
import { config as loadDotenv } from 'dotenv';
import { defineConfig, env } from 'prisma/config';

loadDotenv({ path: '../../.env', quiet: true });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: process.env.DATABASE_URL_UNPOOLED ?? env('DATABASE_URL'),
  },
});
