// API entry point: loads .env in development, validates it, then starts NestJS under /api.
// Run with `pnpm --filter @hrflow/api dev` (watch) or `node dist/main.js` after a build.
import 'reflect-metadata';
import { config as loadDotenv } from 'dotenv';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { loadEnvironment } from './config/environment.js';
import { configureApp } from './security/configure-app.js';

async function bootstrap(): Promise<void> {
  loadDotenv({ path: ['.env', '../../.env'], quiet: true });
  const environment = loadEnvironment();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  configureApp(app, environment);
  app.enableShutdownHooks();
  await app.listen(environment.API_PORT);
}

void bootstrap();
