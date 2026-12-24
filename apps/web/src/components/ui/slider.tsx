// Native range input in the primary colour (prototype `range`); arrow keys move it one step.
// <Slider min={50} max={400} step={10} value={radius} onValueChange={setRadius} />.
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

type SliderProps = Omit<ComponentProps<'input'>, 'type' | 'onChange' | 'value'> & {
  value: number;
  onValueChange: (value: number) => void;
};

export function Slider({ className, onValueChange, ...props }: SliderProps) {
  return (
    <input
      type="range"
      className={cn('my-0.5 h-10 coarse:h-11 w-full cursor-pointer accent-primary', className)}
      onChange={(event) => {
        onValueChange(event.target.valueAsNumber);
      }}
      {...props}
    />
  );
}
