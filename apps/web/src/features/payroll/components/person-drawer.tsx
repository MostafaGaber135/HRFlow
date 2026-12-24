// One person's pay: the salary with its history, monthly allowances and deductions, and the last working day. Each part
// saves on its own. Nothing here reaches a month that is already approved; the server refuses it.
import type { PayrollPerson, PayrollPersonRow } from '@hrflow/shared';
import { Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Note } from '@/components/ui/note';
import { Skeleton } from '@/components/ui/skeleton';
import { formatIsoDate } from '@/lib/calendar-format';
import { usePayrollPerson } from '../api/payroll-api';
import { useCanChangePayroll } from '../hooks/use-can-change';
import { LeavingDate } from './leaving-date';
import { PayItems } from './pay-items';
import { PayrollLoadError } from './payroll-load-error';
import { SalaryHistory } from './salary-history';

export interface PersonPartProps {
  person: PayrollPerson;
  canChange: boolean;
}

function PersonParts({ person }: { person: PayrollPerson }) {
  const { t } = useTranslation('payroll');
  const { locale } = useLocale();
  const canChange = useCanChangePayroll();
  const parts = { person, canChange };
  return (
    <div className="grid gap-6">
      {canChange && person.openFrom ? (
        <Note tone="info" icon={Lock}>
          {t('openFrom', { date: formatIsoDate(person.openFrom, locale) })}
        </Note>
      ) : null}
      <SalaryHistory {...parts} />
      <PayItems {...parts} />
      <LeavingDate key={person.leftOn} {...parts} />
    </div>
  );
}

function PersonBody({ id }: { id: string }) {
  const query = usePayrollPerson(id);
  if (query.data) return <PersonParts person={query.data} />;
  if (query.isError) return <PayrollLoadError onRetry={() => void query.refetch()} />;
  return <Skeleton className="h-96" />;
}

interface PersonDrawerProps {
  person: PayrollPersonRow | undefined;
  onClose: () => void;
}

export function PersonDrawer({ person, onClose }: PersonDrawerProps) {
  const { t } = useTranslation('common');
  const { locale } = useLocale();
  return (
    <Drawer
      open={person !== undefined}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={person?.name[locale] ?? ''}
      closeLabel={t('close')}
      footer={
        <Button variant="outline" onClick={onClose}>
          {t('close')}
        </Button>
      }
    >
      {person ? <PersonBody key={person.id} id={person.id} /> : null}
    </Drawer>
  );
}
