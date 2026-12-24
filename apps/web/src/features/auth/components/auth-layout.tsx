// Two-column auth screen from the prototype: form column (brand, language, theme, card; the design's demo row is left out) and the
// brand hero, exactly one viewport tall with no scrolling (metrics in auth-page.css). Card content comes in as children.
import type { ReactNode } from 'react';
import { BrandMark } from '@/components/ui/brand-mark';
import { RequiredLegend } from '@/components/ui/required-legend';
import { LanguageSwitch } from '@/features/preferences/components/language-switch';
import { ThemeToggle } from '@/features/preferences/components/theme-toggle';
import '../auth-page.css';
import { AuthHero } from './auth-hero';

function AuthTopBar() {
  return (
    <div className="flex items-center gap-2.5 max-[21.25rem]:gap-1">
      <div className="flex items-center gap-2.5">
        <BrandMark />
        {/* The smallest phones need the row for the language and theme buttons; the logo says it alone there. */}
        <b className="text-brand leading-[1.2] max-[21.25rem]:sr-only">HRFlow</b>
      </div>
      <div className="min-w-0 flex-1" />
      <LanguageSwitch />
      <ThemeToggle />
    </div>
  );
}

interface AuthLayoutProps {
  /** Left out when the content brings its own heading, e.g. a success state. */
  title?: string;
  subtitle?: string;
  /** For pages whose subtitle says what to do, not only what the product does. */
  keepSubtitle?: boolean;
  /** The content is a form with required fields: the legend sits on the title's row, so it takes no height. */
  hasRequired?: boolean;
  children: ReactNode;
}

export function AuthLayout({
  title,
  subtitle,
  keepSubtitle = false,
  hasRequired = false,
  children,
}: AuthLayoutProps) {
  return (
    <div className="auth-page safe-x safe-top grid grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] bg-surface max-wide:grid-cols-1">
      <main className="flex min-h-0 flex-col gap-(--auth-stack-gap) bg-bg px-(--auth-pad-x) py-(--auth-pad-y)">
        <AuthTopBar />
        <div className="m-auto w-110 max-w-full rounded-xl border border-border bg-surface p-(--auth-card-pad) shadow-md">
          {/* The gap belongs to the block, so it stays when a short screen hides the subtitle. */}
          {title ? (
            <header className="mb-(--auth-subtitle-gap) grid gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <h1 className="m-0 text-(length:--auth-title-size) leading-(--auth-title-leading) font-bold">
                  {title}
                </h1>
                {hasRequired ? <RequiredLegend className="flex-none" /> : null}
              </div>
              <p data-compact-hide={keepSubtitle ? undefined : true} className="m-0 text-ink-muted">
                {subtitle}
              </p>
            </header>
          ) : null}
          {children}
        </div>
      </main>
      <AuthHero />
    </div>
  );
}
