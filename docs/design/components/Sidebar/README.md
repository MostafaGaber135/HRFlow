The sidebar is the primary navigation on desktop: a 248px column (72px when collapsed) at the inline start, hidden below 760px where a bottom bar takes over.

 **Provide:** the items for the signed-in role. Employee: Home, Request leave, My requests. Manager: Dashboard, Approvals, Team attendance, Reports. Company Admin adds an Administration group: Employees, Roles & permissions, Company settings. Show the pending count on Approvals.

 **States.** Default `ink-muted`; hover `surface-muted` with `ink`; active `primary-soft` with `on-primary-soft` at weight 600 and `aria-current="page"`; collapsed shows icons only with a `title` tooltip. Keyboard focus shows the 2px `focus-ring`.

 **Do** gate items by permission, not by role name. **Don't** show items a user cannot open; hide them.
