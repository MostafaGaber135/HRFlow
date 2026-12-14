Inputs collect text and choices with a label above, optional help text below and an inline error that replaces the help.

 **Provide:** a visible `label` for every field (never placeholder-only), `aria-invalid="true"` on the control when it fails, and the error sentence in `help-error`. Keep emails, phone numbers and passwords `dir="ltr"` inside RTL forms.

 **Pieces.** `input`, `select`, `textarea` (40px high, `radius-md`, `border-strong` border), `input-icon` for a leading icon, `cb` checkbox, `switch` toggle. The icon sits at the inline start and mirrors automatically.

 **Do** validate on submit and say how to fix the problem ("Enter a valid email address."). **Don't** color a field red without a message. Focus shows a solid 2px `focus-ring` outline.
