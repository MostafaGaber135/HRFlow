// The text button "Show password / Hide password" used by the sign-in and set-password forms.
// <RevealPasswordButton revealed={revealed} onToggle={toggle} />; the form switches the input's type.
import { useTranslation } from 'react-i18next';

interface RevealPasswordButtonProps {
  revealed: boolean;
  onToggle: () => void;
}

export function RevealPasswordButton({ revealed, onToggle }: RevealPasswordButtonProps) {
  const { t } = useTranslation('auth');
  return (
    <button
      type="button"
      onClick={onToggle}
      className="inline-flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-ui-sm font-semibold text-primary hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {revealed ? t('hidePassword') : t('showPassword')}
    </button>
  );
}
