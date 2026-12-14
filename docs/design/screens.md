# Screens and flows

The `HRFlowApp` card (Screens group) is one clickable prototype of every screen below, in Arabic RTL and English LTR, light and dark. Open it full size to work in it.

## Controls for reviewers

- **Quick tour** (top bar): three buttons that jump straight into the main flow and tick off as you complete each step: **Check in**, **Request leave**, **Manager approves**.
- **Jump to a screen**: a menu listing every screen and state, including the loading, empty and error tables, the add-employee drawer, the check-out modal and the empty notification panel.
- **Reset demo** restores the sample data and the clock.
- Inside the app: language switch (العربية / English), dark mode, **View as** (Employee, Manager, Company Admin) and the phone icon for the mobile view.
- Tables have a small "Design review" switch (Data, Loading, Empty, Error) so each state can be inspected.

## Screen map by role

| Screen | Employee | Manager | Company Admin |
| --- | --- | --- | --- |
| Sign in and company sign-up | yes | yes | yes |
| Home: live clock, check-in button, location status, today card, leave balances, monthly calendar, recent requests | yes | | |
| Leave request form: type tiles, range picker, reason, attachment, live balance preview | yes | | |
| My requests list with status filter | yes | | |
| Request detail: workflow timeline, details, comments, audit history | own requests | any team request, with decision card | |
| Dashboard: KPI cards, pending approvals, attendance table | | team | whole company |
| Approvals: table with comment box, approve and reject | | yes | |
| Team attendance: search, date, department and status filters | | yes | yes (dashboard) |
| Reports: date range, department, attendance trend line, late arrivals by department, PDF and Excel export, table view | | yes | yes |
| Employees: table with row actions and the add-employee drawer | | | yes |
| Roles and permissions matrix | | | yes |
| Company settings: working hours, office map with geofence radius, leave policies | | | yes |
| Notifications panel, with empty state | yes | yes | yes |
| Mobile employee app with bottom navigation | yes | | |

## Click-through flows

1. **Check in.** Sign in as Employee, press the large check-in button. The status card, calendar and today badge update; the manager is notified. Press it again to check out (a confirmation modal shows hours worked). Switch on "Simulate: outside the office zone" to see the disabled state.
2. **Request leave.** Choose a type, pick dates on the range picker (weekends and holidays are skipped), write a reason, optionally attach a file. The balance preview updates live and blocks the request if the balance is too small. Submit opens the request detail with the workflow timeline.
3. **Manager approves.** View as Manager. The new request is in Pending approvals. Add a comment and Approve, or Reject (a comment is required). The employee's notification, balance, calendar and audit history update.
4. **Admin.** View as Company Admin: add an employee in the drawer, deactivate one from the row menu (with confirmation), change the permission matrix, move the geofence radius and watch the map circle, and export a report.

## Sample data

- Company: Nile Tech Solutions (شركة النيل للحلول التقنية), Cairo. Today is Monday 14 December 2026; the clock starts at 08:52 and runs live.
- People: Ahmed Mohamed (employee, IT), Sara Ali (manager, IT), Hoda Fathy (company admin, HR), Mahmoud Hassan, Mona Ibrahim, Omar Khaled, Yasmin Adel, Tarek Mansour (IT), Karim Abdallah (Sales), Nourhan Samir (Customer Service), Youssef Tarek (Operations), Laila Mostafa (Finance), Hossam Ramadan (Sales, inactive).
- Policies: 21 annual, 15 sick and 6 casual days; 09:00 to 17:00 with a 15-minute grace period; Sunday to Thursday.

## What is simulated

- The clock is a simulated morning on a fixed demo date so every state is reachable. The map is an illustration, not a live map. Export shows a toast but downloads no file. Geofence distance is a toggle. Data resets on reload.
