// Page heading from the prototype's `ph`: title, one muted line, and an optional action or status at the end.
// <PageHeader title={t('title')} subtitle={t('subtitle')} action={<Button …/>} />.
import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: ReactNode;
  subtitle: ReactNode;
  action?: ReactNode;
}

export function PageHeader({ title, subtitle, action }: PageHeaderProps) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-4 max-phone:mb-3.5">
      <div>
        <h1 className="m-0 text-title-lg max-phone:text-title-phone">{title}</h1>
        <p className="m-0 mt-0.5 text-body-sm text-ink-muted">{subtitle}</p>
      </div>
      {action}
    </div>
  );
}
