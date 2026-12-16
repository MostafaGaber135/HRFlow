# Security checklist

What protects HRFlow, where it lives, and which test proves it. Paths are relative to `apps/api` unless noted.

| Topic                | What is in place                                                                                                                                                        | Proof                                                                |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Passwords            | argon2id; at least 8 characters; never returned or logged                                                                                                               | `test/auth`                                                          |
| Sign-in              | Same answer and similar work for wrong password and unknown address; 5 failures lock the address for 15 min; 50 failures or 300 attempts per IP in 15 min               | `test/auth`                                                          |
| Access token         | 15 minutes, in browser memory only; refused when the person is deactivated or the password changed                                                                      | `test/auth`, `test/accounts`                                         |
| Refresh token        | httpOnly, Secure, SameSite=Strict, `/api/auth` only; stored as SHA-256; new one on every use; later reuse ends the whole session family and is written to the audit log | `test/auth`                                                          |
| Several tabs         | Tabs take turns renewing; a repeat within 10 seconds is forgiven; sign-out reaches every tab                                                                            | `test/auth`, web `e2e/flows/session`, `e2e/real/accounts`            |
| CSRF and CORS        | Token in cookie and header plus an origin check on the cookie routes; all other routes need a Bearer token; CORS allowlist                                              | `test/auth`                                                          |
| Password links       | Single use, 1 hour (invite 72), stored as SHA-256, in the URL fragment so servers never log them; same answer for unknown addresses; sessions end after use             | `test/accounts`, web `e2e/real/accounts`                             |
| Permissions          | Checked on the server for every route; a test fails if a route declares none; changes apply to the next request; nobody can hand out more than they hold                | `test/rbac`, `test/employees`                                        |
| Tenant isolation     | `companyId` comes from the token and is added to every query centrally; unknown query types are refused                                                                 | `test/tenant-isolation`, `src/tenancy`, web `e2e/real/company-story` |
| Input                | Zod on every body, query and id; 100 KB JSON limit; errors never repeat the input                                                                                       | `test/auth`, `test/rbac`                                             |
| Attachments          | 5 MB; type read from the content, not the name; stored under a random name outside the web root; always sent as a download                                              | `test/leave`                                                         |
| Attendance           | Server time only; distance recalculated on the server; imprecise positions refused                                                                                      | `test/attendance`                                                    |
| Web headers          | CSP without inline or evaluated scripts, no framing, HSTS, nosniff, restricted browser features                                                                         | web `security-headers.test.ts`, `e2e/real` (no violations)           |
| Production start     | Refuses sample secrets, http addresses and missing mail settings                                                                                                        | `src/config/environment.test.ts`                                     |
| Containers           | Unprivileged users; database and Redis not reachable from outside; secrets only through the environment                                                                 | checked by hand                                                      |
| Dependencies and git | `pnpm audit` and gitleaks in CI, Dependabot, only approved packages may run install scripts                                                                             | `.github`                                                            |

## Accepted risks

- **A phone can lie about its location.** A browser cannot prove where it is. The server refuses imprecise or distant
  positions and audits every check-in, but a person who fakes the device's position gets through.
- **Sign-up reveals whether an address has an account.** The form must say why it cannot continue. It is limited to 5
  sign-ups per hour and IP.
- **Inline styles are allowed** in the web policy, because the menu, dialog and toast libraries insert style elements.
- **The 10-second grace for repeated refreshes** means a thief who reuses a stolen token within those seconds is not
  noticed at that moment. The next late reuse still ends the session.
- **No second factor and no e-mail verification at sign-up.** Neither is in the design.
