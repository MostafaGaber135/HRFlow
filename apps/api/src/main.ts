// API entry point: loads .env in development, validates it, then starts NestJS under /api.
// Run with `pnpm --filter @hrflow/api dev` (watch) or `node dist/main.js` after a build.
import 'reflect-metadata';
import { config as loadDotenv } from 'dotenv';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { loadEnvironment } from './config/environment.js';

const API_PREFIX = 'api';

async function bootstrap(): Promise<void> {
  loadDotenv({ path: ['.env', '../../.env'], quiet: true });
  const environment = loadEnvironment();
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix(API_PREFIX);
  app.enableShutdownHooks();
  await app.listen(environment.API_PORT);
}

void bootstrap();
