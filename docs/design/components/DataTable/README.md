Data tables list people or records with an avatar cell, a status badge, one or two data columns and a row-action menu.

 **Provide:** column headers in `th` (12px, `ink-muted` on `surface-muted`), rows of 12px by 16px cells, a leading avatar for people, a `badge` for status and an icon button with `aria-label` for row actions. Clickable rows use `tr.clickable` and navigate to a detail page.

 **Three states are required.** *Loading* uses 4 to 6 `skel` rows that match the column widths. *Empty* uses `empty` with an icon, a title, one sentence and one next action (clear filters or add). *Error* uses `empty is-error` with a danger icon, a plain explanation and a retry button.

 **Do** keep filters in a bar above the table (search, date, department, status, reset) and update only the table body while typing. **Don't** hide data behind horizontal scroll on desktop; on phones the table scrolls inside `tbl-wrap`.
