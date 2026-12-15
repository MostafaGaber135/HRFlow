// The error state of a card or page whose data could not be loaded, with a "Try again" button.
// <LoadError title={t('errorTitle')} body={t('errorBody')} retryLabel={t('retry')} onRetry={refetch} />.
import { RotateCw, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { EmptyState } from './empty-state';

interface LoadErrorProps {
  title: string;
  body: string;
  retryLabel: string;
  onRetry: () => void;
}

export function LoadError({ title, body, retryLabel, onRetry }: LoadErrorProps) {
  return (
    <EmptyState
      tone="error"
      icon={TriangleAlert}
      title={title}
      description={body}
      action={
        <Button variant="outline" size="sm" onClick={onRetry}>
          <Icon icon={RotateCw} />
          {retryLabel}
        </Button>
      }
    />
  );
}
