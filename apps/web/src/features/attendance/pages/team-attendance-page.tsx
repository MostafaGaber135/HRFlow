// Screen 09 (and its loading, empty and error states 10-12), Team attendance (att.team).
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/hr/page-header';
import { TeamCard } from '../components/team-card';

export function TeamAttendancePage() {
  const { t } = useTranslation('team');
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <TeamCard />
    </>
  );
}
