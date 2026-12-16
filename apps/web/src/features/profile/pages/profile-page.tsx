// /profile, opened from the avatar menu. The design has no screen for it; it follows Company settings: one narrow
// column of titled cards.
import { useTranslation } from 'react-i18next';
import { LoadError } from '@/components/hr/load-error';
import { PageHeader } from '@/components/hr/page-header';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useProfile } from '../api/profile-api';
import { EmploymentCard } from '../components/employment-card';
import { PersonalCard } from '../components/personal-card';
import { PreferencesCard } from '../components/preferences-card';
import { SessionsCard } from '../components/sessions-card';
import { SignInCard } from '../components/sign-in-card';

function ProfileContent() {
  const { t } = useTranslation('profile');
  const query = useProfile();
  if (query.data)
    return (
      <div className="grid content-start gap-5 max-phone:gap-3.5 [&>*]:min-w-0">
        <PersonalCard profile={query.data} />
        <EmploymentCard employment={query.data.employment} />
        <PreferencesCard profile={query.data} />
        <SignInCard email={query.data.email} />
        <SessionsCard />
      </div>
    );
  if (query.isError)
    return (
      <Card>
        <LoadError
          title={t('errorTitle')}
          body={t('errorBody')}
          retryLabel={t('retry')}
          onRetry={() => void query.refetch()}
        />
      </Card>
    );
  return <Skeleton className="h-96 w-full rounded-lg" />;
}

export function ProfilePage() {
  const { t } = useTranslation('profile');
  return (
    <div className="mx-auto max-w-narrow">
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <ProfileContent />
    </div>
  );
}
