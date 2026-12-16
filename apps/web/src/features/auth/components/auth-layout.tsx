// Two-column auth screen from the prototype: form column (brand, language, theme, card, demo row) and the
// brand hero, exactly one viewport tall with no scrolling (metrics in auth-page.css). Card content comes in as children.
import type { ReactNode } from 'react';
import { BrandMark } from '@/components/ui/brand-mark';
import { LanguageSwitch } from '@/features/preferences/components/language-switch';
import { ThemeToggle } from '@/features/preferences/components/theme-toggle';
import '../auth-page.css';
import { AuthHero } from './auth-hero';

function AuthTopBar() {
  return (
    <div className="flex items-center gap-2.5 max-[340px]:gap-1">
      <div className="flex items-center gap-2.5">
        <BrandMark />
        <b className="text-brand leading-[1.2]">HRFlow</b>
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
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthLayout({
  title,
  subtitle,
  keepSubtitle = false,
  children,
  footer,
}: AuthLayoutProps) {
  return (
    <div className="auth-page grid grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] bg-surface max-wide:grid-cols-1">
      <main className="flex min-h-0 flex-col gap-(--auth-stack-gap) bg-bg px-(--auth-pad-x) py-(--auth-pad-y)">
        <AuthTopBar />
        <div className="m-auto w-110 max-w-full rounded-xl border border-border bg-surface p-(--auth-card-pad) shadow-md">
          {/* The gap belongs to the block, so it stays when a short screen hides the subtitle. */}
          {title ? (
            <header className="mb-(--auth-subtitle-gap) grid gap-1.5">
              <h1 className="m-0 text-(length:--auth-title-size) leading-(--auth-title-leading) font-bold">
                {title}
              </h1>
              <p data-compact-hide={keepSubtitle ? undefined : true} className="m-0 text-ink-muted">
                {subtitle}
              </p>
            </header>
          ) : null}
          {children}
        </div>
        {footer}
      </main>
      <AuthHero />
    </div>
  );
}
