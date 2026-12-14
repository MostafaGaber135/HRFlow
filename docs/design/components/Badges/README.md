Badges show a status in a single word or two: attendance (present, late, absent, on leave), request state (draft, pending, approved, rejected) and role.

 **Provide:** the status word. A status always carries text, and attendance badges also carry an icon (check, clock, x, plane) so meaning never depends on color.

 **Mapping.** `badge-success` = present, approved, active. `badge-warning` = late, pending. `badge-danger` = absent, rejected. `badge-info` = on leave, admin role. `badge-neutral` = draft, inactive, not checked in. Use `badge-plain` when an icon replaces the leading dot.

 **Calendar days** use the same soft fills (`success-soft`, `warning-soft`, `danger-soft`, `primary-soft`) with an icon in the corner; weekends are dashed outlines with no fill.

 **Don't** invent new status colors or place badges on `primary` fills.
