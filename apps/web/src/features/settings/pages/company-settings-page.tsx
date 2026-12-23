// Screen 19, Company settings: working hours and the office (co.set) and the leave policies (lv.pol). The server
// sends only the parts this person may manage; one Save button stores them together. Departments (co.set) follow,
// saved one change at a time.
import type { CompanySettings } from '@hrflow/shared';
import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { LoadError } from '@/components/hr/load-error';
import { PageHeader } from '@/components/hr/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { RequiredLegend } from '@/components/ui/required-legend';
import { Skeleton } from '@/components/ui/skeleton';
import { AuditLink } from '@/features/audit/components/audit-link';
import { useCan } from '@/features/authorization/can';
import { useCompanySettings } from '../api/settings-api';
import { HolidaysCard } from '@/features/holidays/components/holidays-card';
import { DepartmentsCard } from '../components/departments-card';
import { LeavePoliciesCard } from '../components/leave-policies-card';
import { OfficeCard } from '../components/office-card';
import { WorkingHoursCard } from '../components/working-hours-card';
import { useSettingsForm } from '../hooks/use-settings-form';

function SettingsHeader({ action }: { action?: ReactNode }) {
  const { t } = useTranslation('settings');
  return <PageHeader title={t('title')} subtitle={t('subtitle')} action={action} />;
}

function SettingsFormView({ settings }: { settings: CompanySettings }) {
  const { t } = useTranslation('settings');
  const { form, submit, saving } = useSettingsForm(settings);
  const canManage = useCan('co.set');
  const canSeeAudit = useCan('audit.view');
  return (
    <>
      <form noValidate onSubmit={(event) => void submit(event)}>
        <SettingsHeader
          action={
            <Button type="submit" disabled={saving}>
              <Icon icon={Check} />
              {t('save')}
            </Button>
          }
        />
        <div className="grid content-start gap-5 max-phone:gap-3.5 [&>*]:min-w-0">
          <RequiredLegend />
          {settings.workplace ? (
            <>
              <WorkingHoursCard form={form} />
              <OfficeCard form={form} />
            </>
          ) : null}
          {settings.leavePolicy ? <LeavePoliciesCard form={form} /> : null}
        </div>
      </form>
      {canManage ? (
        <div className="mt-5 grid gap-5 max-phone:mt-3.5 max-phone:gap-3.5 [&>*]:min-w-0">
          <DepartmentsCard />
          <HolidaysCard initialYear={new Date().getFullYear()} />
        </div>
      ) : null}
      {canSeeAudit ? (
        <p className="mb-0 mt-5 text-body-sm text-ink-muted">
          <Trans t={t} i18nKey="auditNote" components={{ a: <AuditLink /> }} />
        </p>
      ) : null}
    </>
  );
}

function SettingsContent() {
  const { t } = useTranslation('settings');
  const query = useCompanySettings();
  if (query.data) return <SettingsFormView settings={query.data} />;
  return (
    <>
      <SettingsHeader />
      {query.isError ? (
        <Card>
          <LoadError
            title={t('errorTitle')}
            body={t('errorBody')}
            retryLabel={t('retry')}
            onRetry={() => void query.refetch()}
          />
        </Card>
      ) : (
        <Skeleton className="h-96 w-full rounded-lg" />
      )}
    </>
  );
}

export function CompanySettingsPage() {
  return (
    <div className="mx-auto max-w-narrow">
      <SettingsContent />
    </div>
  );
}
