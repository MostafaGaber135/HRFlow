# Roles and permissions

Every API route names the permissions it needs (`apps/api/src/authorization`), and the web app hides what a person
cannot use. The server decides; the web app only follows. The keys and defaults live in
`packages/shared/src/permissions.ts`.

A Company Admin can change what Employee and Manager may do under **Roles & permissions**. The Company Admin role always
has every permission and cannot be edited.

## Defaults

| Key          | Allows                                                       | Employee | Manager | Company Admin |
| ------------ | ------------------------------------------------------------ | :------: | :-----: | :-----------: |
| `att.self`   | Check in and out, see your own attendance                    |   yes    |   yes   |      yes      |
| `att.team`   | Dashboard and team attendance                                |          |   yes   |      yes      |
| `att.edit`   | Correct attendance records                                   |          |         |      yes      |
| `lv.req`     | Request leave, see your own requests and balances            |   yes    |   yes   |      yes      |
| `lv.team`    | Approve the leave of your direct reports, see their balances |          |   yes   |      yes      |
| `lv.all`     | Approve leave in the whole company, see all balances         |          |         |      yes      |
| `lv.pol`     | Leave policy, leave accounts and corrections                 |          |         |      yes      |
| `pp.view`    | See the employee list                                        |          |   yes   |      yes      |
| `pp.edit`    | Add, edit, invite, deactivate people                         |          |         |      yes      |
| `pp.roles`   | Change this matrix                                           |          |         |      yes      |
| `pp.sens`    | Sensitive details used by the leave rules                    |          |         |      yes      |
| `rp.view`    | Open Reports                                                 |          |   yes   |      yes      |
| `rp.export`  | Download reports                                             |          |   yes   |      yes      |
| `co.set`     | Company settings, departments, holidays                      |          |         |      yes      |
| `audit.view` | Activity log                                                 |          |         |      yes      |

Nobody can hand out, or manage a person with, a permission they do not hold themselves.

## Reports

`packages/shared/src/report-access.ts` is the one table behind both the API guard (`@RequireReport`) and the page. A
section a person may not load is not shown at all.

| Section                                        | Needs                                                           | Whose data                                                         |
| ---------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------ |
| Attendance (`GET /reports/attendance`)         | `rp.view`                                                       | Totals of the whole company, no names                              |
| Attendance as PDF or Excel (`…/export`)        | `rp.view` and `rp.export`                                       | The same                                                           |
| Leave balances (`GET /reports/leave-balances`) | `rp.view` and one of `lv.all`, `lv.pol`, `lv.team`              | Everybody with `lv.all` or `lv.pol`; direct reports with `lv.team` |
| Leave balances as Excel (`…/export`)           | `rp.view`, `rp.export` and one of `lv.all`, `lv.pol`, `lv.team` | The same                                                           |
| Upcoming holidays                              | Being signed in                                                 | The company calendar                                               |

So an Employee who is given only `rp.view` sees attendance and holidays, without the leave balances and without download
buttons.

## Activity log

`/admin/audit` and `GET /audit` need `audit.view`. It shows the whole company, so give it only to people who may know what
everybody did. An entry names the details that changed, never their values, and which sensitive detail changed is named
only to people who also have `pp.sens`; the others read "sensitive details".

## The owner

The person who created the company is its owner: a Company Admin whose role, status and address other admins cannot
change (409 `OWNER_PROTECTED`). It is not a role and adds no permission. The owner can transfer it to another active
Company Admin from that person's menu on the Employees page, with their password and a mailed code.
