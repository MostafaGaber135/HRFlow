// Global module that provides the validated environment under the ENVIRONMENT token.
// Inject with @Inject(ENVIRONMENT) private readonly environment: Environment.
import { Global, Module } from '@nestjs/common';
import { ENVIRONMENT, loadEnvironment } from './environment.js';

@Global()
@Module({
  providers: [{ provide: ENVIRONMENT, useFactory: () => loadEnvironment() }],
  exports: [ENVIRONMENT],
})
export class ConfigModule {}
