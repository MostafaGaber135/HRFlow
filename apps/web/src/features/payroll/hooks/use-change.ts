// Runs one change to a person or a run and says how it went: const { change, pending } = usePersonChange(id);
// change({ action: 'addSalary', body }, onDone).
import { useTranslation } from 'react-i18next';
import { notify } from '@/components/ui/toast';
import { useErrorText } from '@/lib/use-error-text';
import {
  useChangePerson,
  useChangeRun,
  type PersonChange,
  type RunChange,
} from '../api/payroll-api';

function useSaid() {
  const { t } = useTranslation('payroll');
  const errorText = useErrorText();
  return (done: (() => void) | undefined, message: string = t('saved')) => ({
    onSuccess: () => {
      notify.success(message);
      done?.();
    },
    onError: (error: Error) => {
      notify.danger(errorText(error));
    },
  });
}

export function usePersonChange(id: string) {
  const mutation = useChangePerson(id);
  const said = useSaid();
  return {
    pending: mutation.isPending,
    change: (change: PersonChange, done?: () => void) => {
      mutation.mutate(change, said(done));
    },
  };
}

export function useRunChange(id: string) {
  const mutation = useChangeRun(id);
  const said = useSaid();
  return {
    pending: mutation.isPending,
    change: (change: RunChange, done?: () => void, message?: string) => {
      mutation.mutate(change, said(done, message));
    },
  };
}
