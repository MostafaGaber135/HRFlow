// "Salaries": everybody with the salary and monthly items that apply today; a row opens their history.
import type { PayrollPersonRow } from '@hrflow/shared';
import { Search, Users } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { EmptyState } from '@/components/hr/empty-state';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { InputWithIcon } from '@/components/ui/input';
import { LinkButton } from '@/components/ui/link-button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ResponsiveTable,
  TABLE_EDGE_INSET,
  TableCell,
  TableHead,
  TableRow,
  TableWrap,
} from '@/components/ui/table';
import { usePayrollPeople } from '../api/payroll-api';
import { Money } from './money';
import { PayrollLoadError } from './payroll-load-error';
import { PersonDrawer } from './person-drawer';

function PersonRow({ person, onOpen }: { person: PayrollPersonRow; onOpen: () => void }) {
  const { t } = useTranslation(['payroll', 'common']);
  const { locale } = useLocale();
  return (
    <TableRow>
      <TableCell card="title">
        <span className="grid justify-items-start leading-[1.35]">
          <LinkButton className="text-ui" onClick={onOpen}>
            {person.name[locale]}
          </LinkButton>
          <small className="text-caption text-ink-muted">
            {person.department?.[locale] ?? t('common:noDepartment')}
          </small>
        </span>
      </TableCell>
      <TableCell label={t('salary')} className="font-semibold">
        {person.salaryPiasters === null ? (
          <Badge tone="warning">{t('noSalary')}</Badge>
        ) : (
          <Money piasters={person.salaryPiasters} />
        )}
      </TableCell>
      <TableCell label={t('allowances')}>
        <Money piasters={person.allowancesPiasters} />
      </TableCell>
      <TableCell label={t('monthlyDeductions')}>
        <Money piasters={person.deductionsPiasters} />
      </TableCell>
      <TableCell card="end">
        {person.active ? null : <Badge tone="neutral">{t('inactive')}</Badge>}
      </TableCell>
    </TableRow>
  );
}

function PeopleTable({
  people,
  onOpen,
}: {
  people: readonly PayrollPersonRow[];
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation('payroll');
  return (
    <TableWrap className={TABLE_EDGE_INSET}>
      <ResponsiveTable>
        <thead>
          <TableRow>
            <TableHead>{t('employee')}</TableHead>
            <TableHead>{t('salary')}</TableHead>
            <TableHead>{t('allowances')}</TableHead>
            <TableHead>{t('monthlyDeductions')}</TableHead>
            <TableHead>
              <span className="sr-only">{t('statusHead')}</span>
            </TableHead>
          </TableRow>
        </thead>
        <tbody>
          {people.map((person) => (
            <PersonRow
              key={person.id}
              person={person}
              onOpen={() => {
                onOpen(person.id);
              }}
            />
          ))}
        </tbody>
      </ResponsiveTable>
    </TableWrap>
  );
}

export function PeopleTab() {
  const { t } = useTranslation('payroll');
  const query = usePayrollPeople();
  const [search, setSearch] = useState('');
  const [openId, setOpenId] = useState<string>();
  if (query.isPending) return <Skeleton className="h-96 w-full rounded-lg" />;
  if (query.isError) return <PayrollLoadError onRetry={() => void query.refetch()} />;
  const wanted = search.trim().toLowerCase();
  const people = query.data.filter(({ name }) =>
    [name.ar, name.en].some((text) => text.toLowerCase().includes(wanted)),
  );
  const open = query.data.find(({ id }) => id === openId);
  return (
    <Card>
      <CardHeader className="flex-wrap">
        <CardTitle className="text-card-title">{t('tabs.people')}</CardTitle>
        <InputWithIcon
          icon={Search}
          type="search"
          className="w-60"
          aria-label={t('searchPeople')}
          placeholder={t('searchPeople')}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
          }}
        />
      </CardHeader>
      {people.length > 0 ? (
        <PeopleTable people={people} onOpen={setOpenId} />
      ) : (
        <EmptyState icon={Users} title={t('nobodyTitle')} description={t('nobodyBody')} />
      )}
      <PersonDrawer
        person={open}
        onClose={() => {
          setOpenId(undefined);
        }}
      />
    </Card>
  );
}
