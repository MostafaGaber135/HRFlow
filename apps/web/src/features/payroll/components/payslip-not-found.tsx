// What an address without a payslip for this person shows. The words are the same whether it is missing or belongs to
// somebody else, as the server's answer is: nobody learns that another person's payslip exists.
import { Link } from '@tanstack/react-router';
import { SearchX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/hr/empty-state';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export function PayslipNotFound() {
  const { t } = useTranslation('payroll');
  return (
    <Card>
      <EmptyState
        icon={SearchX}
        titleAs="h1"
        title={t('payslipNotFoundTitle')}
        description={t('payslipNotFoundBody')}
        action={
          <Button asChild>
            <Link to="/my-month">{t('openMyMonth')}</Link>
          </Button>
        }
      />
    </Card>
  );
}
