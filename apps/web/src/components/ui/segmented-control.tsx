// Segmented control from bundle.css `seg` (e.g. Chart / Table, Data / Loading / Empty / Error), on Radix ToggleGroup.
// <SegmentedControl label="View" value={view} onValueChange={setView} options={[{ value: 'chart', label: 'Chart' }]} />.
import { ToggleGroup } from 'radix-ui';
import { cn } from '@/lib/cn';

export interface SegmentOption<Value extends string> {
  value: Value;
  label: string;
}

interface SegmentedControlProps<Value extends string> {
  label: string;
  value: Value;
  options: readonly SegmentOption<Value>[];
  onValueChange: (value: Value) => void;
  className?: string;
}

export function SegmentedControl<Value extends string>({
  label,
  value,
  options,
  onValueChange,
  className,
}: SegmentedControlProps<Value>) {
  const handleChange = (next: string) => {
    const option = options.find((candidate) => candidate.value === next);
    if (option) onValueChange(option.value);
  };
  return (
    <ToggleGroup.Root
      type="single"
      aria-label={label}
      value={value}
      onValueChange={handleChange}
      className={cn('inline-flex gap-0.5 rounded-md bg-muted p-0.75', className)}
    >
      {options.map((option) => (
        <ToggleGroup.Item
          key={option.value}
          value={option.value}
          className={cn(
            'inline-flex h-7.5 coarse:h-11 coarse:min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-segment border-0 bg-transparent px-3 max-[21.25rem]:px-2',
            'text-body-sm font-semibold text-ink-muted hover:text-ink',
            'data-[state=on]:bg-surface data-[state=on]:text-ink data-[state=on]:shadow-sm',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
          )}
        >
          {option.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}
