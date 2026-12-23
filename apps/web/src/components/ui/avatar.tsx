// Avatar from bundle.css `avatar`: initials on one of five soft tones, covered by the person's picture if they
// have one. <Avatar name="Ahmed Mohamed" seed={user.id} />; the same seed always gets the same tone.
import { UserRound } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AvatarPicture, useHasPicture } from './avatar-pictures';

const TONE_CLASS = [
  'bg-primary-soft text-primary-soft-fg',
  'bg-success-soft text-success-soft-fg',
  'bg-warning-soft text-warning-soft-fg',
  'bg-danger-soft text-danger-soft-fg',
  'border border-border bg-muted text-ink',
] as const;

export type AvatarTone = 0 | 1 | 2 | 3 | 4;

const SIZE_CLASS = {
  lg: 'size-16 text-title-lg leading-none',
  md: 'size-9 text-body-sm leading-none',
  sm: 'size-8 text-caption leading-none',
  xs: 'size-7 text-rail-count leading-none',
};

/** The first letter (or digit) of the first two words that have one; '' when there is none. */
export function initialsOf(name: string): string {
  const letters = name.split(/\s+/).flatMap((word) => /[\p{L}\p{N}]/u.exec(word)?.[0] ?? []);
  return letters.slice(0, 2).join('');
}

export function toneFromSeed(seed: string): AvatarTone {
  let hash = 0;
  for (const character of seed) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }
  return (hash % TONE_CLASS.length) as AvatarTone;
}

interface AvatarProps {
  name: string;
  seed?: string;
  tone?: AvatarTone;
  size?: keyof typeof SIZE_CLASS;
  className?: string;
}

export function Avatar({ name, seed, tone, size = 'md', className }: AvatarProps) {
  const hasPicture = useHasPicture(seed);
  const resolvedTone = tone ?? toneFromSeed(seed ?? name);
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative inline-grid shrink-0 place-items-center rounded-full font-bold uppercase',
        SIZE_CLASS[size],
        TONE_CLASS[resolvedTone],
        className,
      )}
    >
      {initialsOf(name) || <UserRound className="size-1/2" />}
      {seed && hasPicture ? <AvatarPicture personId={seed} /> : null}
    </span>
  );
}
