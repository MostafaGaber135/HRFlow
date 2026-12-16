// Screen 08, Approvals (lv.team or lv.all): requests waiting for this reviewer, earliest leave first, decided in place.
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/hr/page-header';
import { ApprovalsCard } from '../components/approvals-card';

export function ApprovalsPage() {
  const { t } = useTranslation('leave');
  return (
    <>
      <PageHeader title={t('approvalsTitle')} subtitle={t('approvalsSubtitle')} />
      <ApprovalsCard />
    </>
  );
}
