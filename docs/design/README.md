HRFlow is an HR and attendance SaaS for small and mid-sized companies in Egypt and the Arab world. It is Arabic-first with full RTL, ships an English LTR twin, and has light and dark themes. The look is calm, trustworthy and dense enough for tables: indigo for action, teal for success, amber for warnings, red for errors, on a cool near-white page with 12px cards and soft shadows.

Start with the clickable prototype in `HRFlowApp` (Screens group). Its screen map, flows and sample data are in the *Screens and flows* section; React, Tailwind and shadcn/ui guidance is in *Implementing in React*.

## Content fundamentals

- Write Arabic first, then English. Both are real copy, never a literal translation of each other. Keep Arabic in Modern Standard Arabic with an Egyptian-friendly tone: short, direct, polite.
- Address the user in the second person: "سجّل حضورك" / "Check in", "طلباتي" / "My requests". The product never says "we".
- Buttons are verbs: "إرسال الطلب" / "Submit request", "موافقة" / "Approve", "رفض" / "Reject". Titles are nouns: "حضور الفريق" / "Team attendance".
- Sentence case in English. No exclamation marks, no emoji, no all-caps.
- Use Western digits (0–9) in both languages so times, balances and IDs scan the same everywhere. Request IDs and emails stay left-to-right inside RTL text (`dir="ltr"`).
- Dates read "14 ديسمبر 2026" / "14 Dec 2026". Times use 12-hour clocks with ص/م in Arabic and AM/PM in English. Arabic day counts follow the grammar: يوم واحد، يومان، 3 أيام، 11 يومًا.
- Sample people and places are Egyptian: Ahmed Mohamed (أحمد محمد), Sara Ali (سارة علي), Nile Tech Solutions (شركة النيل للحلول التقنية), Cairo, departments such as IT (تقنية المعلومات) and Customer Service (خدمة العملاء). The working week is Sunday to Thursday; Friday and Saturday are the weekend.

## Visual foundations

- **Surfaces.** Page is `bg`. Cards, sidebar, top bar, inputs and modals are `surface` with a `border` hairline and `shadow-sm`. Table headers, hover rows, skeletons and the segmented-control track use `surface-muted`.
- **Text.** Primary text is `ink`; secondary text, labels and axis text are `ink-muted`. Both hold 4.5:1 on `bg`, `surface` and `surface-muted` in every theme. Never set body text in a status color; put it on its `*-soft` fill with the matching `on-*-soft` ink.
- **Brand color.** `primary` (deep indigo) fills the main button, the active nav indicator's text (on `primary-soft`), links, range selection and the attendance line chart. Hover is `primary-hover`. Text on `primary` is `on-primary` (white in light, near-black in dark).
- **Status colors.** `success` teal = present, approved, inside the office zone. `warning` amber = late, pending, outside the zone. `danger` red = absent, rejected, destructive. Each status always travels with a word or an icon (check, clock, x), never color alone. Present, late and absent differ in lightness as well as hue.
- **Type.** One stack, `font-sans`: Inter for Latin and numerals, falling back to IBM Plex Sans Arabic for Arabic glyphs. Load both from Google Fonts (400, 500, 600, 700). Page titles use `title-lg`; card titles `title-md`; body `body`; the live clock `display-lg` with tabular numerals. Arabic uses a 24px body line height so diacritics do not collide.
- **Shape.** Cards, tables, calendar days and panels use `radius-lg` (12px). Buttons, inputs and nav items use `radius-md`. Modals and drawers use `radius-xl`. Badges, avatars, switches and the check-in button use `radius-full`.
- **Spacing.** Card padding is `space-5` (20px) on desktop and `space-4` on mobile; grid gaps are `space-5`; page padding is 32px on desktop and 14px on phones. Table cells use 12px by 16px.
- **Elevation.** Cards rest on `shadow-sm`; popovers, menus and the check-in button use `shadow-md`; modals, drawers and toasts use `shadow-lg`. Overlays dim the page with `overlay`.
- **Focus.** Every interactive element shows a solid 2px `focus-ring` outline with a 2px offset. Control borders use `border-strong` (3:1); decorative dividers use `border`.
- **Motion.** Short and quiet: 150ms color changes, an 8px toast rise, a 24px drawer slide, a skeleton pulse. All stop under `prefers-reduced-motion`.
- **Imagery.** None. The product is built from type, color, icons and data; the sign-in panel is a solid `hero` field with thin clock rings.

## Direction and RTL

- Set `dir="rtl"` and `lang="ar"` on the app root, and flip both for English. Use logical properties only: `margin-inline-start`, `padding-inline-end`, `inset-inline-end`, `text-align: start`, `border-inline-end`. In Tailwind that is `ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`, `start-*`, `end-*`.
- Mirror directional icons (chevrons, back arrows, check-in and check-out arrows, send) with the `.flip` helper; do not mirror clocks, calendars, checks or logos.
- Drawers, toasts and the notification panel open from the inline end. The sidebar sits at the inline start.
- Charts mirror too: in Arabic the time axis runs right to left and value labels sit on the right.
- Numbers, times, emails and IDs stay left-to-right inside Arabic text.

## Iconography

- Inline SVG, 24px grid, 1.8px stroke, round caps and joins, `currentColor`, drawn at 18px in the UI (14px inside badges, 36px in the check-in button). The set follows the Lucide style; use Lucide in the real app.
- Icons carry meaning next to a label; icon-only buttons need an `aria-label`. No emoji and no filled pictograms.
- No logo file exists yet, so the brand mark is a placeholder: a `primary` rounded square holding a check, beside "HRFlow" set in `font-sans` bold. Replace it when a real mark is supplied.

## Roles and navigation

- **Employee** sees Home, Request leave and My requests, with a bottom bar on phones.
- **Manager** sees Dashboard, Approvals (with a pending count), Team attendance and Reports.
- **Company Admin** sees Dashboard and Reports, plus Administration: Employees, Roles & permissions and Company settings.
- The active item is `primary-soft` with `on-primary-soft` text at weight 600. A count badge uses `primary` with `on-primary`.

## Using components

- Build with the primitives in `components/bundle.css` (`btn`, `input`, `select`, `badge`, `card`, `tbl`, `seg`, `modal`, `toast`, `sidebar`, `skel`, `empty`). Each has a preview and a guideline under `components/`.
- Every list or table needs three states designed: loading (`skel` rows), empty (icon, title, one next action) and error (danger icon, plain explanation, a retry button).
- Destructive actions confirm in a modal with a `danger` button; reversible ones confirm with a toast.
- Charts use one hue per job: `primary` for trends, `warning` for lateness. Every chart offers a table view and a hover tooltip.
