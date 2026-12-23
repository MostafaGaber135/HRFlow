// Every hour, the public demo's company gets its sample data back. Does nothing for other companies, nor while
// DEMO_MODE is off.
import { Injectable } from '@nestjs/common';
import { DemoPolicy } from '../demo/demo-policy.js';
import { DemoResetService } from '../demo/demo-reset.service.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { minutes, type CompanyJob } from './company-job.js';

@Injectable()
export class DemoResetJob implements CompanyJob {
  readonly name = 'demo-reset';
  readonly everyMilliseconds = minutes(60);

  constructor(
    private readonly demo: DemoPolicy,
    private readonly data: DemoResetService,
  ) {}

  async run(): Promise<void> {
    if (await this.demo.isDemoCompany(requireCompanyId())) await this.data.reset();
  }
}
