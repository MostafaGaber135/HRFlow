HRFlowApp is the clickable prototype of the whole product: sign-in, the three role experiences, the leave and approval flows, admin screens, reports, notifications, table states and the mobile employee app, in Arabic RTL and English LTR with light and dark themes.

**Use it to review and to copy.** Open the card full size. The *Quick tour* bar walks the main flow (check in, request leave, manager approves) and the *Jump to a screen* menu opens any screen or state. The *View as* menu switches between Employee, Manager and Company Admin so the navigation differences are visible; the phone icon opens the mobile view.

**What it builds on.** Every control is a primitive from `components/bundle.css` and every color, radius, shadow and type size is a token, so each screen can be rebuilt with the matching shadcn/ui component (see *Implementing in React*). Layout adapts to the width of the app itself: below 760px the sidebar becomes a bottom bar and grids collapse to one column.

**Behavior that is simulated.** The clock starts at 08:52 on 14 December 2026, the office map is an illustration, the geofence is a toggle, and export shows a toast without producing a file. Data lives in memory and resets on reload or with *Reset demo*.

**Do** reuse these screens' structure when adding new ones: page header, cards on a 12-column grid, filters above tables, three table states, toasts for results and modals only for confirmations. **Don't** add colors, radii or icons that are not in the tokens and README.
