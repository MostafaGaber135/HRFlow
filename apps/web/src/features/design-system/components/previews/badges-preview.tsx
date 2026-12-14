// Replica of docs/design/components/Badges/preview.html: attendance and request badges, role badge, day key.
import { Check, Clock, Send, ShieldCheck, X } from 'lucide-react';
import { DayStatusChip } from '@/components/hr/day-status-chip';
import { Badge } from '@/components/ui/badge';
import type { SampleCopy } from '../../sample-copy';
import { PaneCaption, PreviewColumns, PreviewRow } from '../preview-frame';

function CalendarKey({ copy }: { copy: SampleCopy }) {
  return (
    <>
      <PaneCaption>{copy.calendarKey}</PaneCaption>
      <PreviewRow>
        <DayStatusChip status="present" label={copy.present} />
        <DayStatusChip status="late" label={copy.late} />
        <DayStatusChip status="absent" label={copy.absent} />
        <DayStatusChip status="leave" label={copy.leaveDay} />
        <DayStatusChip status="holiday" label={copy.holiday} />
      </PreviewRow>
    </>
  );
}

export function BadgesPreview() {
  return (
    <PreviewColumns>
      {(_locale, copy) => (
        <>
          <PreviewRow>
            <Badge tone="success" icon={Check}>
              {copy.present}
            </Badge>
            <Badge tone="warning" icon={Clock}>
              {copy.late}
            </Badge>
            <Badge tone="danger" icon={X}>
              {copy.absent}
            </Badge>
            <Badge tone="info" icon={Send}>
              {copy.onLeave}
            </Badge>
          </PreviewRow>
          <PreviewRow>
            <Badge tone="neutral">{copy.draft}</Badge>
            <Badge tone="warning">{copy.pending}</Badge>
            <Badge tone="success">{copy.approved}</Badge>
            <Badge tone="danger">{copy.rejected}</Badge>
            <Badge tone="info" icon={ShieldCheck}>
              {copy.companyAdmin}
            </Badge>
          </PreviewRow>
          <CalendarKey copy={copy} />
        </>
      )}
    </PreviewColumns>
  );
}
