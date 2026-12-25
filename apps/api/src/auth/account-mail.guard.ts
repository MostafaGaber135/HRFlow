// Closes the routes that only make sense with e-mail (sign-up, codes, password reset, invites) on a public demo that
// sends none (MAIL_MODE=off). In every other mode it lets everything through.
import { Injectable, type CanActivate } from '@nestjs/common';
import { ApiException } from '../common/api-exception.js';
import { DemoPolicy } from '../demo/demo-policy.js';

@Injectable()
export class AccountMailGuard implements CanActivate {
  constructor(private readonly demo: DemoPolicy) {}

  canActivate(): boolean {
    if (this.demo.offersAccountMail) return true;
    throw new ApiException('DEMO_READ_ONLY');
  }
}
