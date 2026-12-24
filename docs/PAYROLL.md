# Payroll

What HRFlow calculates for a month's pay, and what it leaves to people. All of these are the **company's choices, not
rules of the law**. Have a lawyer and an accountant review them before paying anybody from HRFlow: the open questions
are P1 to P14 in [LEAVE-REVIEW-CHECKLIST.md](LEAVE-REVIEW-CHECKLIST.md).

**HRFlow does not calculate income tax or social insurance.** Both are fields a person fills in, labelled "Enter after
review with your accountant". Bank transfers, loans, overtime pay, other currencies and tax tables are not part of it.

## Who sees it

`payroll.view` and `payroll.manage` belong to the company owner and to no role. The owner can open them to Company
Admins from Roles & permissions; the server refuses them for managers and employees, whoever asks. Everybody sees their
own month and, once it is approved, their own payslip. The activity log says who changed what, never an amount.

## The month

| Step     | What can happen                                                                                        |
| -------- | ------------------------------------------------------------------------------------------------------ |
| Draft    | Calculate again as often as needed; decide days; type in tax and insurance; add adjustments; delete it |
| Review   | Go back to draft, or approve. Needs every day decided and an up-to-date calculation                    |
| Approved | Locked for good. Needs the month to be over. Each person is told their payslip is ready                |

- One run per company and month: a unique index in the database, so two people starting it at once get one run.
- The lock is in the database too: triggers refuse any change to, or deletion of, an approved run and everything in it.
- An approved payslip keeps its own copy of the name, job title, department, company name, salary and settings. The
  page and the PDF read only that copy, so later changes never alter it.
- A mistake in an approved month is corrected in the next one, as an adjustment with a reason.
- Salaries and monthly items cannot start or end inside an approved month.

## How pay is worked out

Money is whole piasters everywhere; nothing is a decimal fraction. Each line is rounded once and shows its own sum.

1. **Base salary and monthly items**: amount × days employed ÷ days of the month. A salary change in the month makes
   two lines, one for each salary.
2. **Deducted days**: the salary on that day ÷ 30 for each day. The company can choose the days of the month, or its
   working days, in place of 30. Allowances are not reduced.
3. The deducted days never take more than the salary earned; the payslip then has a line that says so.
4. **Lateness**: off by default. It can be the minutes late, a quarter of a day or half a day.
5. **Tax, insurance and adjustments** as typed in.
6. **Rounding**: to the piaster, or to the pound on a line of its own.
7. **Net pay** stops at zero, with a warning that names what was not covered. A month with every working day deducted
   also gets a warning; it is not changed by itself.

### Worked example

October 2026 (31 days). Hired on 5 October at 12,000, raised to 15,000 from 16 October, with a transport allowance of
1,550 a month. Absent on 12 October; unpaid leave on 22 and 25 October. The accountant gave 300 of tax and 500 of
insurance.

| Line                  | Calculation      |    Amount |
| --------------------- | ---------------- | --------: |
| Base salary, 5 to 15  | 12,000 × 11 ÷ 31 |  4,258.06 |
| Base salary, 16 to 31 | 15,000 × 16 ÷ 31 |  7,741.94 |
| Transport             | 1,550 × 27 ÷ 31  |  1,350.00 |
| Absence               | 12,000 ÷ 30 × 1  |   -400.00 |
| Unpaid leave          | 15,000 ÷ 30 × 2  | -1,000.00 |
| Tax                   | typed in         |   -300.00 |
| Social insurance      | typed in         |   -500.00 |
| **Net pay**           |                  | 11,150.00 |

It is the first test in `apps/api/src/payroll/payroll-calculation.test.ts`.

## Which days are deducted

The days come from the attendance rules ([ATTENDANCE.md](ATTENDANCE.md)) and the leave requests as they are.

| The day                                                        | What happens                                       |
| -------------------------------------------------------------- | -------------------------------------------------- |
| Weekend, holiday, day worked                                   | Paid                                               |
| Approved paid leave, also when it was asked for late           | Paid                                               |
| Approved sick or maternity leave                               | Paid in full, or the part the company sets         |
| Approved or waiting unpaid leave                               | Deducted                                           |
| Absent without a request, or after a rejected request          | Deducted                                           |
| Request still waiting, sent in time, covered by the balance    | Not deducted; the request stays Pending            |
| Request still waiting, sent late or not covered by the balance | The owner must choose, or the month cannot go on   |
| The person does not check in at all                            | Never absence; the payslip carries a note about it |

A forgotten check-in is absence. The owner can choose "Don't deduct" for any day, with a reason that stays with the
run. A request decided after its month was approved is suggested as an adjustment in the next draft; the owner adds it
or ignores it. Nothing is ever taken from the approver's pay.

"My month" uses the same function as the run (`payroll-days.ts`) and the owner's choices for single days, and tests
compare the two. Until approval it is marked "Not final", shows days only, and says "Will be deducted (not final)" or
"Won't be deducted (not final)". The owner's reason never leaves the run.

"Days worked" counts every day with a check-in, also on a day off, as Home does.

## Notice periods

A company setting per leave type: annual leave 7 days before, casual leave the same day, sick leave up to 2 days after
its first day. A late request for annual or casual leave is accepted until the leave starts, and marked "Late notice".
No leave can start in the past, except sick leave within its period and with its document: not in a new request, a
draft or an edit, and a draft whose date has passed is not sent until the date changes. "Today" is the company's own
day. Whoever decides it is reminded after 2 days and
on the day before the leave starts; if it starts undecided, the Company Admins are told.

## Demo

Made-up salaries and two approved months. Payroll can be read and not changed. The hourly reset never touches approved
months; it adds the next one when the calendar moves on ([DEMO.md](DEMO.md)).
