Toasts confirm that an action finished; they appear at the bottom inline-start of the screen and dismiss themselves after about four seconds.

 **Provide:** a short title in the past tense and, optionally, one line of detail. Kinds: `toast-success` (check), `toast-warning`, `toast-danger` and `toast-info`, each with a colored lead icon. Always include a close button with `aria-label`; announce the container with `aria-live="polite"`.

 **Do** use a toast for reversible, low-stakes results (submitted, saved, approved). **Don't** use a toast for errors that block the user; show those inline. On phones toasts span the width above the bottom navigation.
