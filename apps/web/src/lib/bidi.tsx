// Keeps numbers, ranges and IDs left-to-right inside Arabic text ("1–10" must not render as "10–1").
// JSX: <Ltr>EMP-0042</Ltr>. Plain strings (<option>, attributes): isolateLtr('1–10'), isolateNumbers('08:52 ص').
import type { ReactNode } from 'react';

const LEFT_TO_RIGHT_ISOLATE = '⁦';
const POP_DIRECTIONAL_ISOLATE = '⁩';
/** A number run: digits joined by range, time, date or decimal separators, optionally ending in "+". */
const NUMBER_RUN = /\d(?:[\d:.,/–—-]*\d)?\+?/g;

export function Ltr({ children }: { children: ReactNode }) {
  return <bdi dir="ltr">{children}</bdi>;
}

/** Wraps the whole text in Unicode left-to-right isolate marks (for places that only accept text). */
export function isolateLtr(text: string): string {
  if (text.startsWith(LEFT_TO_RIGHT_ISOLATE) && text.endsWith(POP_DIRECTIONAL_ISOLATE)) return text;
  return `${LEFT_TO_RIGHT_ISOLATE}${text}${POP_DIRECTIONAL_ISOLATE}`;
}

/** Isolates every number run inside a sentence, leaving the words around it in the page direction. */
export function isolateNumbers(text: string): string {
  return text
    .split(
      new RegExp(
        `(${LEFT_TO_RIGHT_ISOLATE}[^${POP_DIRECTIONAL_ISOLATE}]*${POP_DIRECTIONAL_ISOLATE})`,
      ),
    )
    .map((part) =>
      part.startsWith(LEFT_TO_RIGHT_ISOLATE) ? part : part.replace(NUMBER_RUN, isolateLtr),
    )
    .join('');
}

/** "1-10" -> "1–10" (en dash, as the design writes ranges), isolated so it reads the same in Arabic. */
export function formatNumberRange(range: string): string {
  return isolateLtr(range.replace('-', '–'));
}
