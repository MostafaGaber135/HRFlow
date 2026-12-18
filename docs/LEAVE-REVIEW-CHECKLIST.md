# Leave and holidays: legal and HR review checklist

This list is for the lawyer and the HR lead who review HRFlow's leave rules before a company relies on them. Each row
is one rule HRFlow applies, the article it is based on, the value HRFlow uses today, and empty columns for who confirmed
it and when. HRFlow's rules are **based on** Labour Law No. 14 of 2025 and are **pending legal review**. HRFlow never
says a company complies with the law.

The official text behind each row, with quotations, is in [LEAVE-LAW.md](LEAVE-LAW.md). Arabic version:
[LEAVE-REVIEW-CHECKLIST.ar.md](LEAVE-REVIEW-CHECKLIST.ar.md).

**How to use it.** Check each row against the law and the company's contracts. Write your name and the date in the last
two columns when you agree, or write what should change. "Company may change" says which way a company policy may move
the value in Company settings. HRFlow refuses any value less generous than the law.

## Rules

| #   | Rule                                       | Article            | Value in HRFlow today                                                              | Company may change        | Status in LEAVE-LAW.md          | Confirmed by | Date |
| --- | ------------------------------------------ | ------------------ | ---------------------------------------------------------------------------------- | ------------------------- | ------------------------------- | ------------ | ---- |
| 1   | Annual leave, first year                   | 124                | 15 days                                                                            | More days                 | verified                        |              |      |
| 2   | Annual leave from the second year          | 124                | 21 days                                                                            | More days                 | verified                        |              |      |
| 3   | Annual leave after 10 years of service     | 124                | 30 days; earlier employers count (optional "earlier service" field)                | More days, fewer years    | verified, with differences      |              |      |
| 4   | Annual leave from age 50                   | 124                | 30 days from the 50th birthday                                                     | More days, younger age    | **conflicting**                 |              |      |
| 5   | Persons with disabilities or short stature | 124                | 45 days (one field for both)                                                       | More days                 | verified, with differences      |              |      |
| 6   | Hazardous, unhealthy or remote work        | 124                | +7 days, flag set by HR per person                                                 | More days                 | verified; jobs set by decree    |              |      |
| 7   | Service before annual leave starts         | 124                | 6 months. Before that, annual and casual requests are refused with a clear message | Fewer months only         | verified                        |              |      |
| 8   | First-year proration                       | 124                | By completed months, rounded up                                                    | No                        | method **needs legal review**   |              |      |
| 9   | Days not counted in a leave request        | 124                | Company weekend and every day in the company holiday calendar                      | Through the calendar      | verified                        |              |      |
| 10  | Minimum leave taken each year              | 125                | 15 days, 6 of them in a row. Shown as a reminder, not enforced                     | More days                 | verified                        |              |      |
| 11  | Settling unused days                       | 125                | Days older than 3 years are marked "to settle" and listed in the report            | Shorter period            | verified                        |              |      |
| 12  | Exam leave notice                          | 126                | 10 days; paid; not taken from annual leave                                         | Shorter notice            | verified                        |              |      |
| 13  | Casual leave per year                      | 128                | 7 days, taken from the annual balance                                              | More days                 | verified                        |              |      |
| 14  | Casual leave per request                   | 128                | 2 days                                                                             | More days                 | verified                        |              |      |
| 15  | Casual leave in the first 6 months         | 124, 128           | Refused, because casual leave is taken from annual leave                           | Follows row 7             | **assumption** (see A2)         |              |      |
| 16  | Childbirth day                             | 128                | 1 paid day, at most 3 times, not taken from annual leave                           | More times                | verified, with differences (S2) |              |      |
| 17  | Official holidays                          | 129, decree 294/25 | 7 fixed-date holidays added by one button; moveable ones entered by HR each year   | Add, edit, delete any day | **unverified** (see A6)         |              |      |
| 18  | Working on an official holiday             | 129                | Marked "Worked on a holiday" in attendance. No pay is calculated                   | No                        | **conflicting** (2x or 3x pay)  |              |      |
| 19  | Absence and lateness on a holiday          | 129                | A holiday is never counted as absent or late                                       | No                        | assumption (see A7)             |              |      |
| 20  | Hajj or Jerusalem leave                    | 130                | 30 calendar days, once, after 5 continuous years with the same employer            | More days                 | "one month" **needs review**    |              |      |
| 21  | Sick leave                                 | 131, 148/2019 76   | A medical document is required. Pay is not calculated                              | No                        | sick pay **unverified**         |              |      |
| 22  | Maternity leave                            | 54                 | 4 calendar months, at least 45 days after birth, at most 3 times, certificate      | More months, more times   | counting **needs review**       |              |      |
| 23  | Balances when the new rules started        | Promulgation 4     | The data migration never lowers a balance                                          | No                        | verified                        |              |      |

## Assumptions

Each assumption is a choice HRFlow made where the law is silent or unclear. A reviewer should confirm or replace each one.

| #   | Assumption                                                                                                                                                                                                       | Where it shows                          | Confirmed by | Date |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ------------ | ---- |
| A1  | The leave year starts on the month the company sets (January by default), not on each person's hire anniversary.                                                                                                 | Balances, report, My balances           |              |      |
| A2  | Casual leave follows the 6-month rule, because Art. 128 says it is taken from annual leave and Art. 124 gives annual leave only after 6 months.                                                                  | Leave form, My balances                 |              |      |
| A3  | Six months are counted as calendar months from the hire date (hired 1 October: leave from 1 April).                                                                                                              | Leave form, My balances                 |              |      |
| A4  | "Over fifty" means from the 50th birthday, the reading more generous to the worker.                                                                                                                              | Entitlement                             |              |      |
| A5  | First-year leave is prorated by completed months and rounded up.                                                                                                                                                 | Entitlement                             |              |      |
| A6  | The 12 paid official holidays come from Minister of Labour decree 294/2025, as reported in the press. The decree text in the Gazette was **not** read.                                                           | Holidays card, official holidays button |              |      |
| A7  | A holiday is a day off for everyone in the company. Nobody is counted absent or late on it, and leave requests skip it.                                                                                          | Attendance, leave counts, dashboard     |              |      |
| A8  | Only the 7 fixed-date holidays are added automatically (7 Jan, 25 Jan, 25 Apr, 1 May, 30 Jun, 23 Jul, 6 Oct). The minister may move one to a Thursday or Sunday in a given year; HR then edits that day by hand. | Holidays card                           |              |      |
| A9  | Eid al-Fitr, Eid al-Adha, Islamic New Year, the Prophet's Birthday and Sham El-Nessim are never guessed. HR enters them once they are announced.                                                                 | Holidays card                           |              |      |
| A10 | Working on a holiday is recorded, not paid. Pay (double or more, or another day off on written request) is left to payroll.                                                                                      | Team attendance                         |              |      |
| A11 | "Hajj month" is 30 calendar days.                                                                                                                                                                                | Leave form                              |              |      |
| A12 | The "to settle" figure counts unused days older than the settlement window (3 years by default). It does not calculate their cash value.                                                                         | Leave balances report, My balances      |              |      |
| A13 | A manager's leave balances report shows only their direct reports. HR (all leave or leave policy permission) sees the whole company.                                                                             | Reports                                 |              |      |
| A14 | Holidays are company-wide. There are no per-branch or per-religion holidays yet.                                                                                                                                 | Holidays card                           |              |      |

## Sign-off

| Role          | Name | Date | Notes |
| ------------- | ---- | ---- | ----- |
| Lawyer        |      |      |       |
| HR lead       |      |      |       |
| Product owner |      |      |       |
