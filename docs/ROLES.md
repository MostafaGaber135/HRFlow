# Roles and permissions

Every API route names the permissions it needs (`apps/api/src/authorization`), and the web app hides what a person
cannot use. The server decides; the web app only follows. The keys and defaults live in
`packages/shared/src/permissions.ts`.

A Company Admin can change what Employee and Manager may do under **Roles & permissions**. The Company Admin role always
has every permission except payroll and cannot be edited, with one exception: the owner may open payroll to it.

## Defaults

| Key          | Allows                                                       | Employee | Manager | Company Admin |
| ------------ | ------------------------------------------------------------ | :------: | :-----: | :-----------: |
| `att.self`   | Check in and out, see your own attendance                    |   yes    |   yes   |      yes      |
| `att.team`   | Dashboard and team attendance of your direct reports         |          |   yes   |      yes      |
| `att.edit`   | See and correct everybody's attendance                       |          |         |      yes      |
| `lv.req`     | Request leave, see your own requests and balances            |   yes    |   yes   |      yes      |
| `lv.team`    | Approve the leave of your direct reports, see their balances |          |   yes   |      yes      |
| `lv.all`     | Approve leave in the whole company, see all balances         |          |         |      yes      |
| `lv.pol`     | Leave policy, leave accounts and corrections                 |          |         |      yes      |
| `pp.view`    | See your direct reports, without email or mobile             |          |   yes   |      yes      |
| `pp.edit`    | See everybody; add, edit, invite, deactivate people          |          |         |      yes      |
| `pp.roles`   | Change this matrix                                           |          |         |      yes      |
| `pp.sens`    | Sensitive details used by the leave rules                    |          |         |      yes      |
| `rp.view`    | Open Reports                                                 |          |   yes   |      yes      |
| `rp.export`  | Download reports                                             |          |   yes   |      yes      |
| `co.set`     | Company settings, departments, holidays                      |          |         |      yes      |
| `audit.view` | Activity log                                                 |          |         |      yes      |

| `payroll.view` | See salaries, payroll runs and everybody's payslips | | | |
| `payroll.manage` | Change salaries, calculate and approve payroll | | | |

The owner always holds both payroll permissions, without a grant. Nobody can hand out, or manage a person with, a permission they do not hold themselves.

## Whose data a person sees

An employee can have one line manager: an active person of the same company, never themselves and nobody who already
reports to them. A manager sees only the people who report to them **directly**, not themselves and not their reports'
reports. One table decides this for every route, `apps/api/src/authorization/people-scope.ts`:

| Data                                                              | Everybody with       | Otherwise      |
| ----------------------------------------------------------------- | -------------------- | -------------- |
| Team attendance, Dashboard, attendance report, monthly report     | `att.edit`           | Direct reports |
| Leave requests in Approvals and in `GET /leave/requests/:id`      | `lv.all`             | Direct reports |
| Leave balances report                                             | `lv.all` or `lv.pol` | Direct reports |
| `GET /employees` (email and mobile only for those with `pp.edit`) | `pp.edit`            | Direct reports |

## Payroll

Salaries are the most private data HRFlow holds, so they follow stricter rules, checked on the server
(`effectivePermissions` in `packages/shared/src/permissions.ts`):

- The **owner** holds `payroll.view` and `payroll.manage` by being the owner. Handing over the company hands them over.
- Only the owner can open payroll to the **Company Admin** role, and then every Company Admin has it. Another admin who
  tries gets 403.
- The **Employee** and **Manager** roles can never hold them: the server refuses the grant, and ignores one that is in the
  database anyway. A manager does not see the salaries of their team.
- Everybody sees **their own** payslip (`GET /me/payslips`, `GET /payslips/:id` and its PDF) once the month is approved, and
  their own month (`GET /me/month`). Somebody else's payslip, or one that is not approved, is "not found".
- Notifications and the activity log never carry an amount.

## Reports

`packages/shared/src/report-access.ts` is the one table behind both the API guard (`@RequireReport`) and the page. A
section a person may not load is not shown at all.

| Section                                        | Needs                                                           | Whose data                                                         |
| ---------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------ |
| Attendance (`GET /reports/attendance`)         | `rp.view`                                                       | Totals: everybody with `att.edit`; direct reports otherwise        |
| Attendance as PDF or Excel (`…/export`)        | `rp.view` and `rp.export`                                       | The same                                                           |
| Leave balances (`GET /reports/leave-balances`) | `rp.view` and one of `lv.all`, `lv.pol`, `lv.team`              | Everybody with `lv.all` or `lv.pol`; direct reports with `lv.team` |
| Leave balances as Excel (`…/export`)           | `rp.view`, `rp.export` and one of `lv.all`, `lv.pol`, `lv.team` | The same                                                           |
| Upcoming holidays                              | Being signed in                                                 | The company calendar                                               |

So an Employee who is given only `rp.view` sees attendance and holidays, without the leave balances and without download
buttons. The figures are those of their direct reports; somebody nobody reports to reads why the report is empty.

## Activity log

`/admin/audit` and `GET /audit` need `audit.view`. It shows the whole company, so give it only to people who may know what
everybody did. An entry names the details that changed, never their values, and which sensitive detail changed is named
only to people who also have `pp.sens`; the others read "sensitive details".

## The owner

The person who created the company is its owner: a Company Admin whose role, status and address other admins cannot
change (409 `OWNER_PROTECTED`). It is not a role; the only permissions it adds are the two for payroll. The owner can transfer it to another active
Company Admin from that person's menu on the Employees page, with their password and a mailed code.

## Who a leave request waits for

One function decides it (`apps/api/src/leave/leave-approver.ts`), and the form, the request page, Approvals, the badge
and the e-mails all read its answer:

1. **The line manager**, if one is set, is active, has accepted the invite and holds `lv.team` or `lv.all`.
2. Otherwise **every active person with `lv.all`**, except the person asking. Nobody approves their own leave.
3. If nobody is left, the request is **approved automatically** when it is sent. The form says so before sending, and
   the audit log records "Auto-approved: no other approver".

People with `lv.all` see every waiting request and may decide any of them. One that waits for a line manager says so,
and is not counted in their badge or e-mailed to them.

When the approver changes (a new line manager, a deactivated account, a role that may no longer approve), waiting
requests move at once and the new approver is told. An hourly job does the same for anything that was missed.
