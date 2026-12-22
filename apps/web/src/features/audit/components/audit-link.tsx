// A link to the activity log inside a sentence or under a heading, for those who may open it; others see the same
// words as plain text. <AuditLink>activity log</AuditLink>.
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useCan } from '@/features/authorization/can';

export function AuditLink({ children }: { children?: ReactNode }) {
  const canOpen = useCan('audit.view');
  if (!canOpen) return <>{children}</>;
  return (
    <Link
      to="/admin/audit"
      className="font-semibold text-inherit underline underline-offset-2 focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {children}
    </Link>
  );
}
