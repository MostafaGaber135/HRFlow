Buttons trigger actions: one `btn-primary` per view for the main action, `btn-outline` for secondary actions, `btn-ghost` for tertiary ones.

 **Provide:** a verb label, an optional leading icon (18px, mirrored with `.flip` if directional), and `aria-label` on icon-only buttons.

 **Variants.** `btn-primary` (indigo), `btn-outline`, `btn-ghost`, `btn-success` (approve), `btn-danger` (confirm a destructive action) and `btn-danger-soft` (reject beside an approve button). Sizes: `btn-sm` 32px, default 40px, `btn-lg` 48px. `btn-icon` makes a square.

 **Do** keep approve and reject side by side with the same size. **Do** show disabled buttons at half opacity with a reason nearby. **Don't** put two primary buttons in one toolbar, and don't use `btn-danger` unless a modal confirms the action.

 Focus shows a 2px `focus-ring` outline; text on `primary` is `on-primary`.
