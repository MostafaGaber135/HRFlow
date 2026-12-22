// Employees feature: list, add, edit and (de)activate people of the caller's company (screens 16 and 17).
// PasswordHasher gives new accounts an unusable password until the person accepts the e-mailed invite.
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PasswordHasher } from '../auth/password-hasher.js';
import { MailModule } from '../mail/mail.module.js';
import { EmployeeInvites } from './employee-invites.js';
import { EmployeeSensitiveService } from './employee-sensitive.service.js';
import { EmployeesController } from './employees.controller.js';
import { EmployeesService } from './employees.service.js';
import { ForeignAddressService } from './foreign-address.service.js';
import { OwnershipService } from './ownership.service.js';

@Module({
  imports: [AuthModule, MailModule],
  controllers: [EmployeesController],
  providers: [
    EmployeesService,
    EmployeeInvites,
    EmployeeSensitiveService,
    ForeignAddressService,
    OwnershipService,
    PasswordHasher,
  ],
})
export class EmployeesModule {}
