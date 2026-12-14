// Layout shell shared by every replica page: the two-column AR/EN grid, panes and captions of the reference previews.
// <PreviewColumns>{(locale, copy) => …}</PreviewColumns> renders one RTL Arabic pane and one LTR English pane.
import { Direction } from 'radix-ui';
import type { ReactNode } from 'react';
import { directionOf, type AppLocale } from '@/i18n';
import { cn } from '@/lib/cn';
import { SAMPLE_COPY, type SampleCopy } from '../sample-copy';

const PANE_LOCALES: readonly AppLocale[] = ['ar', 'en'];

type PaneRenderer = (locale: AppLocale, copy: SampleCopy) => ReactNode;

export function PaneCaption({ children }: { children: ReactNode }) {
  return (
    <p className="m-0 mb-2.5 text-caption leading-[inherit] font-semibold text-ink-muted">
      {children}
    </p>
  );
}

interface PreviewPaneProps {
  locale: AppLocale;
  className?: string;
  render: PaneRenderer;
}

export function PreviewPane({ locale, className, render }: PreviewPaneProps) {
  const dir = directionOf(locale);
  const copy = SAMPLE_COPY[locale];
  return (
    <Direction.Provider dir={dir}>
      <div
        data-locale-root
        dir={dir}
        lang={locale}
        className={cn('rounded-lg border border-border bg-bg p-5 text-ui text-ink', className)}
      >
        <PaneCaption>{copy.paneCaption}</PaneCaption>
        {render(locale, copy)}
      </div>
    </Direction.Provider>
  );
}

/** The two side-by-side panes used by most previews (`.cols`). */
export function PreviewColumns({ children }: { children: PaneRenderer }) {
  return (
    <div className="grid grid-cols-2 gap-4">
      {PANE_LOCALES.map((locale) => (
        <PreviewPane key={locale} locale={locale} render={children} />
      ))}
    </div>
  );
}

/** Wrapping row of items (`.wrapr`). */
export function PreviewRow({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn('mb-4 flex flex-wrap items-center gap-2.5', className)}>{children}</div>
  );
}

/** Vertical stack whose children stop at 420px (`.stack`). */
export function PreviewStack({ children }: { children: ReactNode }) {
  return <div className="grid gap-3.5 *:max-w-105">{children}</div>;
}
