// The error state every payroll page and tab shows when its data could not be loaded.
import { useTranslation } from 'react-i18next';
import { LoadError } from '@/components/hr/load-error';
import { Card } from '@/components/ui/card';

export function PayrollLoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation(['payroll', 'common']);
  return (
    <Card>
      <LoadError
        title={t('errorTitle')}
        body={t('errorBody')}
        retryLabel={t('common:retry')}
        onRetry={onRetry}
      />
    </Card>
  );
}
