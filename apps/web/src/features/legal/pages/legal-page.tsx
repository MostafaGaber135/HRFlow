// /terms and /privacy: short plain texts about what the product really does, opened from the sign-up form.
// The words are in the "legal" translations; whoever runs HRFlow should have them reviewed (docs/README.md).
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { BrandMark } from '@/components/ui/brand-mark';
import { Button } from '@/components/ui/button';
import { LanguageSwitch } from '@/features/preferences/components/language-switch';
import { ThemeToggle } from '@/features/preferences/components/theme-toggle';

export function LegalPage({ page }: { page: 'terms' | 'privacy' }) {
  const { t } = useTranslation('legal');
  const sections = t(page, { returnObjects: true });
  return (
    <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] content-start justify-items-center gap-5 bg-bg px-[max(1rem,env(safe-area-inset-left,0px),env(safe-area-inset-right,0px))] pt-[calc(1.25rem+env(safe-area-inset-top,0px))] pb-5">
      <div className="flex w-full max-w-170 items-center gap-2.5 max-[21.25rem]:gap-1">
        <BrandMark />
        <b className="text-brand leading-[1.2] max-[21.25rem]:sr-only">HRFlow</b>
        <div className="flex-1" />
        <LanguageSwitch />
        <ThemeToggle />
      </div>
      <main className="grid w-full max-w-170 gap-6 rounded-xl border border-border bg-surface p-7 shadow-md max-sm:p-5">
        <h1 className="m-0 text-title-lg">{t(`${page}Title`)}</h1>
        {sections.map((section) => (
          <section key={section.title} className="grid gap-1.5">
            <h2 className="m-0 text-title-sm">{section.title}</h2>
            <p className="m-0 text-ink-muted">{section.body}</p>
          </section>
        ))}
        <Button asChild variant="outline" className="w-fit">
          <Link to="/signup">{t('back')}</Link>
        </Button>
      </main>
    </div>
  );
}
