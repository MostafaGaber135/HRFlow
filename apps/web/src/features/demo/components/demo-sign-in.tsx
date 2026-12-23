// Under the sign-in form, only on the public demo: one click opens the sample company as its owner, a manager or an
// employee. The server picks the account; no address or password is in the web app.
import { DEMO_ROLES, type DemoRole } from '@hrflow/shared';
import { useMutation } from '@tanstack/react-query';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { useEnterApp } from '@/features/auth/hooks/use-auth-actions';
import { useErrorText } from '@/lib/use-error-text';
import { demoSignIn, useDemoEnabled } from '../api/demo-api';

function useDemoSignIn() {
  const errorText = useErrorText();
  const enterApp = useEnterApp();
  const request = useMutation({ mutationFn: demoSignIn });
  const open = (role: DemoRole) => {
    request.mutate(role, {
      onSuccess: enterApp,
      onError: (error) => {
        notify.danger(errorText(error));
      },
    });
  };
  return { open, pending: request.isPending };
}

function DemoButtons() {
  const { t } = useTranslation('demo');
  const titleId = useId();
  const { open, pending } = useDemoSignIn();
  return (
    <div
      role="group"
      aria-labelledby={titleId}
      data-demo-row
      className="mt-(--auth-form-gap) grid gap-2 border-t border-border pt-(--auth-form-gap)"
    >
      <span id={titleId} className="text-center text-body-sm text-ink-muted">
        {t('tryAs')}
      </span>
      <div className="grid grid-cols-3 gap-2">
        {DEMO_ROLES.map((role) => (
          <Button
            key={role}
            variant="outline"
            className="px-1"
            disabled={pending}
            onClick={() => {
              open(role);
            }}
          >
            {t(role)}
          </Button>
        ))}
      </div>
    </div>
  );
}

export function DemoSignIn() {
  return useDemoEnabled() ? <DemoButtons /> : null;
}
