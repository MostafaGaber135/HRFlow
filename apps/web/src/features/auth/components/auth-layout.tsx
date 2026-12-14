// Two-column auth screen from the prototype: form column (brand, language, theme, card, demo row) and the
// brand hero. Used by the sign-in and sign-up pages; the card content comes in as children.
import type { ReactNode } from 'react';
import { BrandMark } from '@/components/ui/brand-mark';
import { LanguageSwitch } from '@/features/preferences/components/language-switch';
import { ThemeToggle } from '@/features/preferences/components/theme-toggle';
import { AuthHero } from './auth-hero';

function AuthTopBar() {
  return (
    <div className="flex items-center gap-2.5">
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
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <div className="grid h-dvh grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] bg-surface max-wide:grid-cols-1">
      <main className="flex flex-col gap-5 overflow-auto bg-bg px-10 py-5 max-phone:p-4">
        <AuthTopBar />
        <div className="m-auto w-110 max-w-full rounded-xl border border-border bg-surface p-7 shadow-md max-phone:p-5">
          <h1 className="m-0 text-title-lg max-phone:text-title-phone">{title}</h1>
          <p className="m-0 mt-1 mb-5 text-ink-muted">{subtitle}</p>
          {children}
        </div>
        {footer}
      </main>
      <AuthHero />
    </div>
  );
}
