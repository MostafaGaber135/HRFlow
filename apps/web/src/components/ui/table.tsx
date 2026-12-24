// Data table primitives from bundle.css `tbl`: muted header, 12px x 16px cells, hover rows, skeleton rows.
// Compose <TableWrap><Table><thead><TableRow><TableHead/>…; pair with TanStack Table for sorting and paging.
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { Skeleton } from './skeleton';

/** True while the content is wider than its box, so that the keyboard can reach the box and scroll it. */
function useOverflow() {
  const ref = useRef<HTMLDivElement>(null);
  const [overflowing, setOverflowing] = useState(false);
  useEffect(() => {
    const box = ref.current;
    if (!box || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      setOverflowing(box.scrollWidth > box.clientWidth);
    });
    observer.observe(box);
    if (box.firstElementChild) observer.observe(box.firstElementChild);
    return () => {
      observer.disconnect();
    };
  }, []);
  return { ref, overflowing };
}

interface TableWrapProps extends ComponentProps<'div'> {
  /** For a table with many columns: it needs more room before it is shown as a table. */
  manyColumns?: boolean;
}

export function TableWrap({ className, manyColumns = false, ...props }: TableWrapProps) {
  const { ref, overflowing } = useOverflow();
  return (
    <div
      ref={ref}
      tabIndex={overflowing ? 0 : undefined}
      className={cn(
        'overflow-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
        manyColumns ? '@container/wide-table' : '@container/table',
        className,
      )}
      {...props}
    />
  );
}

export function Table({ className, ...props }: ComponentProps<'table'>) {
  return (
    <table
      className={cn('w-full border-separate border-spacing-0 text-ui', className)}
      {...props}
    />
  );
}

export function TableHead({ className, ...props }: ComponentProps<'th'>) {
  return (
    <th
      role="columnheader"
      className={cn(
        'whitespace-nowrap bg-muted px-4 py-2.5 text-start text-caption font-semibold text-ink-muted',
        className,
      )}
      {...props}
    />
  );
}

export function TableRow({
  className,
  clickable = false,
  ...props
}: ComponentProps<'tr'> & { clickable?: boolean }) {
  return (
    <tr
      role="row"
      className={cn('[tbody_&]:hover:*:bg-muted', clickable && 'cursor-pointer', className)}
      {...props}
    />
  );
}

/** Where a cell goes on a phone card: across the top (title), on its own line (wide) or in the corner (end). */
export type CardPlace = 'title' | 'wide' | 'end';

interface TableCellProps extends ComponentProps<'td'> {
  /** The column's name, shown above the value when a ResponsiveTable shows cards. */
  label?: string;
  card?: CardPlace;
}

export function TableCell({ className, label, card, ...props }: TableCellProps) {
  return (
    <td
      role="cell"
      data-label={label}
      data-card={card}
      className={cn('border-t border-border px-4 py-3 align-middle', className)}
      {...props}
    />
  );
}

/** A Table that turns into one card per row where its box is too narrow for a table (styles in globals.css); give its cells labels.
 *  The parts carry explicit roles: browsers drop table meaning from elements that are no longer shown as a table. */
export function ResponsiveTable(props: ComponentProps<'table'>) {
  return <Table role="table" data-cards="" {...props} />;
}

export interface SkeletonColumn {
  /** Width of the text bar in spacing units' class form, e.g. 'w-17.5'. Empty string leaves the cell blank. */
  barClassName: string;
  withAvatar?: boolean;
}

/** One loading row whose bars match the real columns' widths. */
export function TableSkeletonRow({ columns }: { columns: SkeletonColumn[] }) {
  return (
    <TableRow>
      {columns.map((column, index) => (
        <TableCell key={index} card={column.withAvatar ? 'title' : undefined}>
          {column.withAvatar ? (
            <span className="flex items-center gap-3">
              <Skeleton onTable className="size-9 flex-none rounded-full" />
              <Skeleton onTable className={column.barClassName} />
            </span>
          ) : column.barClassName ? (
            <Skeleton onTable className={column.barClassName} />
          ) : null}
        </TableCell>
      ))}
    </TableRow>
  );
}

/** HRFlowApp's tables inset the first and last columns by 20px instead of 16px. */
export const TABLE_EDGE_INSET =
  '[&_td:first-child]:ps-5 [&_th:first-child]:ps-5 [&_td:last-child]:pe-5 [&_th:last-child]:pe-5';
