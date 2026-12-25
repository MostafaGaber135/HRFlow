# The public demo

With `DEMO_MODE=true` anybody can open the sample company, Nile Tech Solutions, with one click on the sign-in page: as
the owner, a manager or an employee. It is **off by default**. Off, `POST /api/demo/sign-in` answers 404 and the web app
shows no trace of it.

## Turning it on

Give the demo a server and a **database of its own**, never one with real companies. Then, in its environment:

| Setting        | Value for the demo                                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `DEMO_MODE`    | `true`                                                                                                                          |
| `JOBS_ENABLED` | `true` on one server: it prepares the data and runs the hourly reset; or `false` without Redis, see below                       |
| `MAIL_MODE`    | `off`: no mail server is needed; or `smtp` as in any production server. Nothing is ever sent to the demo accounts, in any mode. |

An empty database is enough: the server creates the company, its 13 accounts and their data. Their password is random
and nobody knows it. Do not run `db:seed` there.

With `MAIL_MODE=smtp` the sign-up page keeps working on a demo server, and a company created there is an ordinary one: it
is not reset, and its people get their codes by e-mail. With `MAIL_MODE=off`, which the API accepts only together with
`DEMO_MODE=true`, there is no e-mail at all: the web app hides sign-up and "Forgot password?", and the server refuses them
and every other step that needs a code or an e-mailed link (403 `DEMO_READ_ONLY`).

## Is it ready?

The server answers first and prepares the data behind that. `/api/health` is for the host: is the server up, does the
database answer. `/api/demo` is about the demo:

| Answer        | Meaning                                                                  |
| ------------- | ------------------------------------------------------------------------ |
| `enabled`     | This server is a demo. When it is not, this is the whole answer.         |
| `ready`       | The sample company exists, complete. The three buttons appear only then. |
| `accountMail` | False with `MAIL_MODE=off`.                                              |

If creating or resetting the data fails, it is tried again up to five times, after 5, 10, 20 and 40 seconds, and the log
gives the reason and what visitors have meanwhile. After the fifth time the next try is the next start, or the next
hourly reset when the company exists.

## Without Redis

A demo with `JOBS_ENABLED=false` and `MAIL_MODE=off` may leave out `REDIS_URL`; every other server needs it. Then nothing
runs by itself: the first visitor to an empty database starts the creation, and the host's timer calls
`GET /api/demo/reset` with `Authorization: Bearer <CRON_SECRET>`. Without the right secret the answer is 401, and on a
server that is not the demo 404. The same database lock as for the hourly reset keeps several servers from creating two
companies. Sign-in limits are then counted by each process for itself. [FREE-DEMO.md](FREE-DEMO.md) puts this on Vercel.

## What a visitor can do

Reading and exporting work as for anybody with that role. **Every change is refused by the server** (403
`DEMO_READ_ONLY`), also on routes added later, unless the route is marked `@AllowedInDemo()`:

- Check in and check out. The office restriction is off for this company only, and a visitor's position is neither
  asked for nor stored.
- Send a leave request, with a type and dates; withdrawing it is refused like any other change. The server writes the reason itself ("Demo request"),
  and refuses files and drafts. Types that need a document are not offered.
- Approve or reject. A comment is dropped; a rejection gets the server's fixed text.

Payroll is open to the "Company Admin" visitor, who is the owner, for reading only.

There is a limit of 30 one-click sign-ins per address in 15 minutes. "Employee" opens an account that has not checked in
today while there is one, so each visitor can try it.

## Strangers share the accounts

- Nothing about a visitor is kept: no IP address, browser name, known device or sign-in entry in the activity log.
- The device list shows only the visitor's own session, without details. Exit ends that session and no other.
- Password sign-in, password reset, invites and "This wasn't me" do not work for these accounts, and they get no e-mail.
- Until the next reset visitors do see each other's check-ins, requests and decisions. That is why no free text is taken.
- Limits counted per account, such as exports and leave requests per hour, are shared by everybody using that account.

## The hourly reset

Once an hour, and right after the server starts, the demo company's data is put back and moved so that it ends today. It
is one transaction under a lock, payroll included: visitors use the old data until the new is complete, and if anything
fails the old data stays as it was. Signing in and reading go on meanwhile; a visitor's own change waits until it is done. Every statement names the demo company or
its accounts; `apps/api/test/demo.integration.test.ts` compares every other company before and after.

**Approved payroll is never touched.** The reset does not delete, edit or unlock an approved month. The company has
made-up salaries and its last two finished months approved; when a new month ends, the next reset approves that one as
well, and the older ones stay.

Visitors stay signed in through a reset. A request somebody was looking at may be gone afterwards.

## Language

The demo speaks one language at a time. Names are stored in both languages, and forms show only the one on screen. Other
sample texts (reasons, comments, job titles, the allowance, a file's name) are answered in the language on the visitor's
screen (`Accept-Language`), and so are payslips, reports and the sample medical reports. This is about the sample texts
only: what a real company types is never translated. Language and theme are kept on the visitor's device, not in the
shared account.

`pnpm test:demo` opens every page of the owner, a manager and an employee in both languages on a real demo server, with
every tab, menu and dialog, and fails on a word of the other language. Allowed in Arabic: e-mail addresses, employee
numbers, request codes, product names (HRFlow, OpenStreetMap) and file formats. It cannot read pictures: the street
names on the office map come from the map service, in the local language.

## Turning it off

Set `DEMO_MODE=false` and restart. Open demo sessions end on their next request. The company and its accounts stay in the
database, and nobody can sign in to accounts the demo created, because nobody has their password.
