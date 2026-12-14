# Implementing in React

The prototype is plain HTML so it runs anywhere; it is written to map one-to-one onto a React, Tailwind and shadcn/ui build.

## Tokens to Tailwind

Load `tokens.css`, then point Tailwind at the CSS variables so light and dark switch with `data-theme`.

```js
// tailwind.config.js
module.exports = {
  darkMode: ["class", '[data-theme="dark"]'],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "var(--bg)", surface: "var(--surface)", muted: "var(--surface-muted)",
        border: "var(--border)", "border-strong": "var(--border-strong)",
        ink: "var(--ink)", "ink-muted": "var(--ink-muted)",
        primary: { DEFAULT: "var(--primary)", hover: "var(--primary-hover)", fg: "var(--on-primary)", soft: "var(--primary-soft)", "soft-fg": "var(--on-primary-soft)" },
        success: { DEFAULT: "var(--success)", fg: "var(--on-success)", soft: "var(--success-soft)", "soft-fg": "var(--on-success-soft)" },
        warning: { DEFAULT: "var(--warning)", fg: "var(--on-warning)", soft: "var(--warning-soft)", "soft-fg": "var(--on-warning-soft)" },
        danger: { DEFAULT: "var(--danger)", fg: "var(--on-danger)", soft: "var(--danger-soft)", "soft-fg": "var(--on-danger-soft)" },
        ring: "var(--focus-ring)",
      },
      borderRadius: { sm: "var(--radius-sm)", md: "var(--radius-md)", lg: "var(--radius-lg)", xl: "var(--radius-xl)" },
      boxShadow: { sm: "var(--shadow-sm)", md: "var(--shadow-md)", lg: "var(--shadow-lg)" },
      fontFamily: { sans: ["Inter", "IBM Plex Sans Arabic", "system-ui", "sans-serif"] },
    },
  },
};
```

Map shadcn's semantic variables to these tokens (`--background: var(--bg)`, `--card: var(--surface)`, `--primary: var(--primary)`, `--destructive: var(--danger)`, `--ring: var(--focus-ring)`, `--radius: 12px`) so stock shadcn components pick up the brand.

## Language, direction and theme

- Keep `lang` and `dir` on `<html>`; a small `LocaleProvider` holds `"ar" | "en"` and sets `dir` to `rtl` or `ltr`. Wrap shadcn's Radix primitives in `DirectionProvider` so menus, selects and sliders follow it.
- Use logical utilities everywhere: `ms-2`, `me-2`, `ps-4`, `pe-4`, `text-start`, `start-0`, `end-0`, `border-s`. Add `rtl:-scale-x-100` to directional icons.
- Translate with `next-intl` or `react-i18next`; store full sentences, not fragments, because Arabic plurals differ (يوم، يومان، أيام).
- Theme: toggle `data-theme="dark"` on `<html>` and persist it.

## Component map

| HRFlow piece | shadcn/ui | Notes |
| --- | --- | --- |
| `btn` variants | `Button` | variants: default (primary), outline, ghost, success, destructive, destructive-soft |
| `input`, `select`, `textarea` | `Input`, `Select`, `Textarea`, `Label` | error state sets `aria-invalid` |
| `cb`, `switch` | `Checkbox`, `Switch` | |
| `badge` | `Badge` | variants success, warning, danger, info, neutral; optional icon |
| `card` | `Card` | `rounded-lg`, `shadow-sm` |
| `tbl` | `Table` + TanStack Table | sticky header, row skeletons, `EmptyState`, `ErrorState` |
| `modal` | `AlertDialog` | destructive confirmations |
| Drawer (add employee) | `Sheet` side `end` | form uses React Hook Form + zod |
| `toast` | `Sonner` | success, warning, error, info |
| `sidebar`, `nav-item` | `Sidebar` | collapsible to a 72px rail; role decides the items |
| `seg` | `ToggleGroup` or `Tabs` | |
| Range picker | `Calendar` (react-day-picker) in a `Popover` | `weekStartsOn={0}`, `dir`, `disabled` for weekends and holidays |
| Notifications | `Popover` | bottom sheet on phones |
| Progress bars | `Progress` | |
| Row menu | `DropdownMenu` | |
| Avatar | `Avatar` | initials fallback |
| Skeleton | `Skeleton` | |

## Suggested structure

```
src/
  app/(auth)/login, signup
  app/(app)/home, leave/new, requests, requests/[id]
  app/(app)/dashboard, approvals, team, reports
  app/(app)/admin/employees, roles, settings
  components/ui/*            shadcn primitives with the tokens above
  components/hr/*            CheckInCard, LeaveBalanceCards, AttendanceCalendar,
                             LeaveRangePicker, ApprovalsTable, RequestTimeline,
                             AuditList, GeofenceMap, PermissionMatrix, EmptyState
  lib/permissions.ts         the permission keys below
```

Permission keys used by the matrix: `att.self`, `att.team`, `att.edit`, `lv.req`, `lv.team`, `lv.all`, `lv.pol`, `pp.view`, `pp.edit`, `pp.roles`, `rp.view`, `rp.export`, `co.set`. Gate navigation and routes with them, not with role names.

## Data shapes

```ts
type Role = "employee" | "manager" | "admin";
type LeaveType = "annual" | "sick" | "casual" | "unpaid";
type RequestStatus = "draft" | "pending" | "approved" | "rejected";
type AttendanceStatus = "present" | "late" | "absent" | "leave" | "weekend" | "holiday";

interface LeaveRequest {
  id: string; employeeId: string; type: LeaveType;
  from: string; to: string; days: number;       // working days only
  reason: string; attachment?: string; status: RequestStatus;
  comments: { by: string; text: string; at: string }[];
  audit: { at: string; by: string; event: "created" | "submitted" | "approved" | "rejected" | "commented" }[];
}
```

## Pieces that need a real service

- **Geofence.** Compare `navigator.geolocation` with the office point and radius from Company settings on the server, not the client; the prototype only toggles it.
- **Map.** Replace the illustration with Leaflet or Mapbox GL and a `Circle` at the radius; keep the circle in `primary` at 12% fill.
- **Charts.** Recharts: a `LineChart` in `primary` with `reversed` on the X axis when `dir="rtl"`, and a horizontal `BarChart` in `warning`. Keep the Table toggle and the tooltip.
- **Export.** Generate PDF and Excel on the server and stream the file; the prototype only shows the toast.
- **Time.** Use the server clock for check-in times and the company time zone (Africa/Cairo).
