// "Quick demo sign-in" row from the design. In this real app it only fills in a seeded sample account's email
// and moves focus to the password: no password is shipped to the browser and no sign-in is skipped.
// Shown in development or when VITE_DEMO_SIGN_IN=true; never meant for production builds.
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

const DEMO_EMAIL_DOMAIN = 'nile-tech.example';
export const DEMO_ACCOUNTS = [
  { key: 'demoEmployee', email: `ahmed.mohamed@${DEMO_EMAIL_DOMAIN}` },
  { key: 'demoManager', email: `sara.ali@${DEMO_EMAIL_DOMAIN}` },
  { key: 'demoAdmin', email: `hoda.fathy@${DEMO_EMAIL_DOMAIN}` },
] as const;

export const DEMO_SIGN_IN_ENABLED =
  import.meta.env.DEV || import.meta.env.VITE_DEMO_SIGN_IN === 'true';

export function DemoSignIn({ onPick }: { onPick: (email: string) => void }) {
  const { t } = useTranslation('auth');
  if (!DEMO_SIGN_IN_ENABLED) return null;
  return (
    <div
      data-testid="demo-sign-in"
      className="flex flex-wrap items-center justify-center gap-(--auth-demo-gap)"
    >
      <span data-compact-hide className="text-caption font-normal text-ink-muted">
        {t('quickDemo')}
      </span>
      {DEMO_ACCOUNTS.map((account) => (
        <Button
          key={account.key}
          variant="outline"
          size="sm"
          className="h-(--auth-demo-h)"
          type="button"
          onClick={() => {
            onPick(account.email);
          }}
        >
          {t(account.key)}
        </Button>
      ))}
    </div>
  );
}
