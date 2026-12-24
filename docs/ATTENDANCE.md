# Attendance rules

How HRFlow decides what a day is. The server decides everything here; the browser only sends a location and a
confirmation. Times are in the company's time zone.

## When tracking starts

Attendance counts for a person from the **latest** of:

1. their hire date,
2. the day they were added to HRFlow,
3. the day the company was created.

Earlier days show "—" in the calendar and in team attendance, for every role, the owner included. They are never
absent and are in no rate, average or count of a report.

## What a day shows

The first line that fits wins:

| Day                                              | Shown as       |
| ------------------------------------------------ | -------------- |
| The person checked in                            | Present / Late |
| Before tracking starts                           | —              |
| A holiday in the company calendar                | Holiday        |
| Not one of the company's weekly working days     | Weekend        |
| Inside approved leave                            | On leave       |
| Today with no check-in yet, or a day to come     | Not checked in |
| A past working day with no check-in and no leave | Absent         |

Two flags can stand beside the status: **Worked on a day off** and **Left early**.

## Lateness

- Lateness counts **from the start of work**. The grace period only decides **who** is late.
- With work from 09:00 and 15 minutes of grace: 09:15 is present with 0 minutes late, 09:16 is late by 16 minutes.

## Working on a day off

- Checking in on a weekend or holiday is allowed after a confirmation. The server refuses it without one
  (`DAY_OFF_CONFIRMATION`).
- The day is flagged "Worked on a day off", and is never late, absent or left early.
- It is in no attendance rate. The report, the PDF and the Excel file count these check-ins on their own.
- Payroll adds nothing for it; the days are counted on the payslip's record (docs/PAYROLL.md and
  docs/LEAVE-REVIEW-CHECKLIST.md, A10 and A21).
- When a holiday is added, moved or deleted, check-ins already stored on those dates are classified again with the
  current working hours, and each change is in the activity log. Changing the **weekly** working days does not touch
  past check-ins.

## Checking out

- One check-out a day. Before the end of a working day it asks for a confirmation
  (`EARLY_CHECKOUT_CONFIRMATION`), and the day is flagged "Left early".
- Check-outs from before this rule existed are not flagged.

## Daily target

The target on Home is the length of the working day in Company settings (09:00 to 17:00 is 8 hours).

## Location

With an office on the map, a check-in must be inside its zone. Without one there is no zone, and no message mentions
it.

## Rates in reports

- Attendance rate: days attended (present or late) ÷ working days the person was tracked.
- Absence rate: days absent ÷ the same days. What is left is leave.
- Today counts only once the working day is over.
- People who were invited and have not set a password yet are not counted.
- The department summary counts, for each department in the viewer's scope: its active people, their attendance rate,
  late arrivals, and the finished working days they spent on approved leave.
