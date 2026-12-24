// One-choice list in the design's field style (bundle.css `select`), on Radix Select: the list opens 6px below the
// field at its width, rounded with a shadow, scrolls past ten rows and opens upwards when there is no room below.
// Keyboard: arrows, Home/End, type to jump, Enter/Space to pick, Escape to close; follows the page's direction.
// <Select aria-label="Status" value={v} onValueChange={setV} options={[{ value: 'all', label: 'All' }]} />.
import { Check, ChevronDown } from 'lucide-react';
import { Select as RadixSelect } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { controlClassName } from './input';

export interface SelectOption {
  value: string;
  label: string;
}

/** Gap between the field and its open list. */
export const LIST_OFFSET = 6;
const CHEVRON_STROKE_WIDTH = 2.4;

/** The open list's panel, shared with Combobox and TimePicker so all three look alike. Above drawers and dialogs
 * (z-60), since a list opened from a field in a drawer must show over it. */
export const listPanelClassName =
  'z-70 overflow-hidden rounded-lg border border-border bg-surface text-ink shadow-md outline-none';
/** One row of an open list; `data-highlighted` is the keyboard or pointer position. */
export const listItemClassName = cn(
  'relative flex min-h-9 coarse:min-h-11 cursor-pointer items-center gap-2 rounded-md ps-2.5 pe-8 text-start text-body-sm text-ink',
  'outline-none select-none data-highlighted:bg-muted data-disabled:cursor-not-allowed data-disabled:opacity-50',
  'aria-selected:font-medium',
);

interface SelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: readonly SelectOption[];
  id?: string;
  name?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
  'aria-invalid'?: true | undefined;
  'aria-describedby'?: string | undefined;
  'aria-required'?: true | undefined;
  /** Shown in the open list when there is nothing to pick, e.g. "No departments yet" with an action. */
  empty?: ReactNode;
}

function SelectTrigger({ props }: { props: SelectProps }) {
  const { placeholder, className } = props;
  return (
    <RadixSelect.Trigger
      id={props.id}
      aria-label={props['aria-label']}
      aria-invalid={props['aria-invalid']}
      aria-describedby={props['aria-describedby']}
      aria-required={props['aria-required']}
      className={cn(
        controlClassName,
        'group flex h-10 coarse:h-11 cursor-pointer items-center justify-between gap-2 ps-3 pe-3 text-start',
        'data-placeholder:text-ink-muted disabled:opacity-70',
        className,
      )}
    >
      <span className="min-w-0 truncate">
        <RadixSelect.Value placeholder={placeholder} />
      </span>
      <RadixSelect.Icon asChild>
        <ChevronDown
          aria-hidden="true"
          strokeWidth={CHEVRON_STROKE_WIDTH}
          className="size-4 shrink-0 text-border-strong transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none"
        />
      </RadixSelect.Icon>
    </RadixSelect.Trigger>
  );
}

function SelectList({ options, empty }: Pick<SelectProps, 'options' | 'empty'>) {
  return (
    <RadixSelect.Portal>
      <RadixSelect.Content
        position="popper"
        sideOffset={LIST_OFFSET}
        collisionPadding={8}
        className={cn(
          listPanelClassName,
          'w-(--radix-select-trigger-width) max-h-[min(320px,var(--radix-select-content-available-height))]',
        )}
      >
        <RadixSelect.Viewport className="p-1.5">
          {options.length === 0 && empty ? <div className="p-1">{empty}</div> : null}
          {options.map((option) => (
            <RadixSelect.Item key={option.value} value={option.value} className={listItemClassName}>
              <RadixSelect.ItemText>{option.label}</RadixSelect.ItemText>
              <RadixSelect.ItemIndicator className="absolute inset-e-2.5 inline-flex text-primary">
                <Check aria-hidden="true" className="size-4" />
              </RadixSelect.ItemIndicator>
            </RadixSelect.Item>
          ))}
        </RadixSelect.Viewport>
      </RadixSelect.Content>
    </RadixSelect.Portal>
  );
}

export function Select(props: SelectProps) {
  const { value, onValueChange, options, disabled, empty } = props;
  return (
    <RadixSelect.Root
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      name={props.name}
    >
      <SelectTrigger props={props} />
      <SelectList options={options} empty={empty} />
    </RadixSelect.Root>
  );
}
