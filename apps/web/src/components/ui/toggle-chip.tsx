// Pill that switches one option on or off (prototype `chip`), e.g. a working day.
// <ToggleChip pressed={on} onPressedChange={setOn}>Sunday</ToggleChip>.
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface ToggleChipProps {
  pressed: boolean;
  onPressedChange: (pressed: boolean) => void;
  children: ReactNode;
}

export function ToggleChip({ pressed, onPressedChange, children }: ToggleChipProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={() => {
        onPressedChange(!pressed);
      }}
      className={cn(
        'h-8.5 coarse:h-11 cursor-pointer rounded-full border border-border-strong bg-surface px-3.5 text-ui-sm font-semibold text-ink',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        pressed && 'border-primary bg-primary text-primary-fg',
      )}
    >
      {children}
    </button>
  );
}
