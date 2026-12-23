// What the rest of the API needs to know about the public demo: DemoPolicy, and the language of the sample texts.
// The way in and the hourly reset are in demo-access.module.ts.
import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { EMAIL_DOMAIN } from './data/sample-data.js';
import { DemoLanguageInterceptor } from './demo-language.interceptor.js';
import { DEMO_EMAIL_DOMAIN, DemoPolicy } from './demo-policy.js';

@Global()
@Module({
  providers: [
    { provide: DEMO_EMAIL_DOMAIN, useValue: EMAIL_DOMAIN },
    DemoPolicy,
    { provide: APP_INTERCEPTOR, useClass: DemoLanguageInterceptor },
  ],
  exports: [DemoPolicy],
})
export class DemoModule {}
