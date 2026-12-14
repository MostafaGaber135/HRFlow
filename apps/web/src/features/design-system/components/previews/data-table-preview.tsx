// Replica of docs/design/components/DataTable/preview.html: rows with avatars and badges, plus the three
// required states — loading (skeleton rows), empty (icon, title, one action) and error (danger icon, retry).
import { Check, Clock, Ellipsis, Inbox, RotateCw, TriangleAlert } from 'lucide-react';
import { EmptyState } from '@/components/hr/empty-state';
import { Avatar, type AvatarTone } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import {
  Table,
  TableCell,
  TableHead,
  TableRow,
  TableSkeletonRow,
  TableWrap,
} from '@/components/ui/table';
import { isolateNumbers } from '@/lib/bidi';
import type { SampleCopy } from '../../sample-copy';
import { PaneCaption, PreviewColumns } from '../preview-frame';

const LOADING_COLUMNS = [
  { barClassName: 'w-27.5', withAvatar: true },
  { barClassName: 'w-17.5' },
  { barClassName: 'w-15' },
  { barClassName: '' },
];
const LOADING_ROW_KEYS = ['first', 'second'];

function TableHeader({ copy }: { copy: SampleCopy }) {
  return (
    <thead>
      <TableRow>
        <TableHead>{copy.employee}</TableHead>
        <TableHead>{copy.status}</TableHead>
        <TableHead>{copy.checkIn}</TableHead>
        <TableHead />
      </TableRow>
    </thead>
  );
}

function PeopleRows({ copy }: { copy: SampleCopy }) {
  return (
    <tbody>
      {copy.people.map((person, index) => (
        <TableRow key={person.name}>
          <TableCell className="whitespace-nowrap">
            <span className="flex items-center gap-2.5">
              <Avatar name={person.name} tone={index as AvatarTone} />
              <span className="grid leading-[1.35]">
                <b>{person.name}</b>
                <small className="text-(length:--text-caption) text-ink-muted">
                  {person.department}
                </small>
              </span>
            </span>
          </TableCell>
          <TableCell className="whitespace-nowrap">
            {index === 2 ? (
              <Badge tone="warning" icon={Clock}>
                {copy.late}
              </Badge>
            ) : (
              <Badge tone="success" icon={Check}>
                {copy.present}
              </Badge>
            )}
          </TableCell>
          <TableCell className="whitespace-nowrap">{isolateNumbers(person.time)}</TableCell>
          <TableCell className="whitespace-nowrap">
            <IconButton label={copy.actions}>
              <Icon icon={Ellipsis} />
            </IconButton>
          </TableCell>
        </TableRow>
      ))}
    </tbody>
  );
}

function TableCard({ copy, loading }: { copy: SampleCopy; loading: boolean }) {
  return (
    <Card className="mb-3.5 overflow-hidden">
      <TableWrap>
        <Table>
          <TableHeader copy={copy} />
          {loading ? (
            <tbody>
              {LOADING_ROW_KEYS.map((key) => (
                <TableSkeletonRow key={key} columns={LOADING_COLUMNS} />
              ))}
            </tbody>
          ) : (
            <PeopleRows copy={copy} />
          )}
        </Table>
      </TableWrap>
    </Card>
  );
}

function StateCards({ copy }: { copy: SampleCopy }) {
  return (
    <div className="grid grid-cols-2 gap-3.5">
      <Card>
        <EmptyState
          icon={Inbox}
          title={copy.emptyTitle}
          description={copy.emptyBody}
          action={
            <Button variant="outline" size="sm">
              {copy.clearFilters}
            </Button>
          }
        />
      </Card>
      <Card>
        <EmptyState
          tone="error"
          icon={TriangleAlert}
          title={copy.errorTitle}
          description={copy.errorBody}
          action={
            <Button variant="outline" size="sm">
              <Icon icon={RotateCw} />
              {copy.retry}
            </Button>
          }
        />
      </Card>
    </div>
  );
}

export function DataTablePreview() {
  return (
    <PreviewColumns>
      {(_locale, copy) => (
        <>
          <TableCard copy={copy} loading={false} />
          <PaneCaption>{copy.loading}</PaneCaption>
          <TableCard copy={copy} loading />
          <StateCards copy={copy} />
        </>
      )}
    </PreviewColumns>
  );
}
