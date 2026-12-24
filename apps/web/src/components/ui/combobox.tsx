// A one-choice list with a search box (ARIA combobox + listbox), on Radix Popover: opens 6px below the field at its
// width (or wider), scrolls, and opens upwards when there is no room below. Arrow keys, Page Up/Down, Enter to pick,
// Escape to close; the search matches Arabic and English alike (hamza, taa marbuta and diacritics are ignored).
import { Check, ChevronDown, Plus, Search } from 'lucide-react';
import { Popover as RadixPopover } from 'radix-ui';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/cn';
import { controlClassName } from './input';
import { LIST_OFFSET, listItemClassName, listPanelClassName } from './select';

export interface ComboboxOption {
  value: string;
  label: string;
  /** Other words that find it, e.g. the English name of a country or its dial code. */
  keywords?: readonly string[];
  /** Shown before the label in the list, e.g. a flag. */
  leading?: ReactNode;
  /** Shown at the end of the row, e.g. "+20". */
  trailing?: ReactNode;
}

const PAGE_STEP = 8;
const CHEVRON_STROKE_WIDTH = 2.4;

/** Lower case, no diacritics (Arabic harakat, Latin accents) or tatweel, and the letters people type interchangeably made one. */
export function searchable(text: string): string {
  return text
    .toLocaleLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}|\u0640/gu, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

export function filterOptions(options: readonly ComboboxOption[], query: string) {
  const wanted = searchable(query);
  if (!wanted) return options;
  return options.filter((option) =>
    [option.label, ...(option.keywords ?? [])].some((text) => searchable(text).includes(wanted)),
  );
}

export interface ComboboxProps {
  value: string;
  onValueChange: (value: string) => void;
  options: readonly ComboboxOption[];
  /** Names the search box: "Search countries". */
  searchLabel: string;
  /** Shown when nothing matches, or when there is nothing at all. */
  emptyText: string;
  /** Under the empty text when the list itself is empty, e.g. "Create department". */
  emptyAction?: ReactNode;
  /** When nothing matches the typed words: a row that makes them a new option, e.g. "Create 'Quality'". */
  create?: { label: (text: string) => string; onCreate: (text: string) => void };
  placeholder?: string;
  /** What the closed field shows; the chosen option's label by default. */
  renderValue?: (option: ComboboxOption | undefined) => ReactNode;
  id?: string;
  disabled?: boolean;
  className?: string;
  /** For a list wider than its field, e.g. "min-w-72". */
  listClassName?: string;
  'aria-label'?: string;
  'aria-invalid'?: true | undefined;
  'aria-describedby'?: string | undefined;
  'aria-required'?: true | undefined;
}

type ActiveRow = ReturnType<typeof useActiveRow>;

/** Arrow keys move one row (wrapping), Page Up/Down eight, Enter picks. */
function listKeys(rows: ActiveRow, pickActive: () => void) {
  return (event: KeyboardEvent<HTMLInputElement>) => {
    const keys: Record<string, () => void> = {
      ArrowDown: () => {
        rows.move(1);
      },
      ArrowUp: () => {
        rows.move(-1);
      },
      PageDown: () => {
        rows.jump(PAGE_STEP);
      },
      PageUp: () => {
        rows.jump(-PAGE_STEP);
      },
      Enter: pickActive,
    };
    const action = keys[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  };
}

function useActiveRow(count: number, start: number) {
  const [active, setActive] = useState(start);
  const clamp = (index: number) => Math.max(0, Math.min(count - 1, index));
  return {
    active: count === 0 ? -1 : clamp(active),
    setActive,
    move: (step: number) => {
      setActive((index) => (count === 0 ? -1 : (clamp(index) + step + count) % count));
    },
    jump: (step: number) => {
      setActive((index) => clamp(index + step));
    },
  };
}

interface SearchBoxProps {
  label: string;
  listId: string;
  activeId: string | undefined;
  query: string;
  onQuery: (query: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

function SearchBox({ label, listId, activeId, query, onQuery, onKeyDown }: SearchBoxProps) {
  return (
    <div className="relative border-b border-border p-1.5">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute start-4 top-1/2 size-4 -translate-y-1/2 text-ink-muted"
      />
      <input
        role="combobox"
        aria-label={label}
        aria-expanded="true"
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeId}
        autoComplete="off"
        spellCheck={false}
        value={query}
        placeholder={label}
        className="h-9 coarse:h-11 w-full rounded-md border-0 bg-muted ps-8.5 pe-2.5 text-body-sm text-ink placeholder:text-ink-muted focus:outline-2 focus:outline-ring"
        onChange={(event) => {
          onQuery(event.target.value);
        }}
        onKeyDown={onKeyDown}
      />
    </div>
  );
}

interface OptionRowsProps {
  shown: readonly ComboboxOption[];
  value: string;
  rows: ActiveRow;
  optionId: (index: number) => string;
  pick: (option: ComboboxOption) => void;
}

function OptionRows({ shown, value, rows, optionId, pick }: OptionRowsProps) {
  return (
    <>
      {shown.map((option, index) => (
        <li
          key={option.value}
          id={optionId(index)}
          data-index={index}
          role="option"
          aria-selected={option.value === value}
          data-highlighted={index === rows.active ? '' : undefined}
          className={listItemClassName}
          onPointerMove={() => {
            rows.setActive(index);
          }}
          onClick={() => {
            pick(option);
          }}
        >
          {option.leading}
          <span className="min-w-0 flex-1 truncate">{option.label}</span>
          {option.trailing}
          {option.value === value ? (
            <Check aria-hidden="true" className="absolute end-2.5 size-4 text-primary" />
          ) : null}
        </li>
      ))}
    </>
  );
}

interface ListProps {
  props: ComboboxProps;
  close: () => void;
}

const CREATE = '\u0000create';

/** The options that match, or the "Create …" row when none does. */
function shownOptions({ options, create }: ComboboxProps, query: string) {
  const found = filterOptions(options, query);
  const text = query.trim();
  if (found.length > 0 || !text || !create) return found;
  return [{ value: CREATE, label: create.label(text), leading: <Plus aria-hidden="true" /> }];
}

function useComboboxList(props: ComboboxProps, close: () => void) {
  const { value, onValueChange, create } = props;
  const listId = useId();
  const [query, setQuery] = useState('');
  const shown = useMemo(() => shownOptions(props, query), [props, query]);
  const rows = useActiveRow(
    shown.length,
    Math.max(
      0,
      shown.findIndex((o) => o.value === value),
    ),
  );
  const optionId = (index: number) => `${listId}-${String(index)}`;
  const pick = (option: ComboboxOption | undefined) => {
    if (!option) return;
    if (option.value === CREATE) create?.onCreate(query.trim());
    else onValueChange(option.value);
    close();
  };
  const onKeyDown = listKeys(rows, () => {
    pick(shown[rows.active]);
  });
  return {
    listId,
    query,
    shown,
    rows,
    optionId,
    pick,
    onKeyDown,
    search: (next: string) => {
      setQuery(next);
      rows.setActive(0);
    },
  };
}

function ComboboxList({ props, close }: ListProps) {
  const { options, value, searchLabel, emptyText, emptyAction } = props;
  const list = useComboboxList(props, close);
  const { listId, query, shown, rows, optionId, pick } = list;
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${String(rows.active)}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [rows.active]);
  return (
    <>
      <SearchBox
        label={searchLabel}
        listId={listId}
        activeId={rows.active >= 0 ? optionId(rows.active) : undefined}
        query={query}
        onQuery={list.search}
        onKeyDown={list.onKeyDown}
      />
      <ul
        ref={listRef}
        id={listId}
        role="listbox"
        aria-label={props['aria-label']}
        className="m-0 max-h-[min(280px,calc(var(--radix-popover-content-available-height)-64px))] list-none overflow-y-auto p-1.5"
      >
        <OptionRows shown={shown} value={value} rows={rows} optionId={optionId} pick={pick} />
      </ul>
      {shown.length === 0 ? (
        <div role="status" className="grid justify-items-center gap-2 px-3 pt-1 pb-4 text-center">
          <span className="text-body-sm text-ink-muted">{emptyText}</span>
          {options.length === 0 ? emptyAction : null}
        </div>
      ) : null}
    </>
  );
}

function ComboboxTrigger({ props }: { props: ComboboxProps }) {
  const { value, options, placeholder, renderValue, disabled, className } = props;
  const selected = options.find((option) => option.value === value);
  const shownValue = renderValue ? renderValue(selected) : selected?.label;
  return (
    <RadixPopover.Trigger
      type="button"
      // A select-only combobox (ARIA 1.2): named by its label, its text is the value, as with Select.
      role="combobox"
      id={props.id}
      disabled={disabled}
      aria-haspopup="listbox"
      aria-label={props['aria-label']}
      aria-invalid={props['aria-invalid']}
      aria-describedby={props['aria-describedby']}
      aria-required={props['aria-required']}
      className={cn(
        controlClassName,
        'group flex h-10 coarse:h-11 cursor-pointer items-center justify-between gap-2 px-3 text-start disabled:opacity-70',
        className,
      )}
    >
      <span
        className={cn('flex min-w-0 items-center gap-2 truncate', !shownValue && 'text-ink-muted')}
      >
        {shownValue ?? placeholder}
      </span>
      <ChevronDown
        aria-hidden="true"
        strokeWidth={CHEVRON_STROKE_WIDTH}
        className="size-4 shrink-0 text-border-strong transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none"
      />
    </RadixPopover.Trigger>
  );
}

export function Combobox(props: ComboboxProps) {
  const [open, setOpen] = useState(false);
  return (
    <RadixPopover.Root open={open} onOpenChange={setOpen}>
      <ComboboxTrigger props={props} />
      <RadixPopover.Portal>
        <RadixPopover.Content
          side="bottom"
          align="start"
          sideOffset={LIST_OFFSET}
          collisionPadding={8}
          className={cn(
            listPanelClassName,
            'w-(--radix-popover-trigger-width)',
            props.listClassName,
          )}
        >
          <ComboboxList
            props={props}
            close={() => {
              setOpen(false);
            }}
          />
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}
