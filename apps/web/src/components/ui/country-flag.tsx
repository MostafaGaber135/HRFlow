// A country's flag as an SVG picture (country-flag-icons, 3:2), served as a plain file at /flags/EG.svg (see
// flags-plugin.ts): only the flags on screen are fetched and none is in the bundle. Decorative: the country's name is
// always said next to it.
import { cn } from '@/lib/cn';

const COUNTRY = /^[A-Z]{2}$/;

export function flagUrl(country: string): string | undefined {
  return COUNTRY.test(country) ? `${import.meta.env.BASE_URL}flags/${country}.svg` : undefined;
}

export function CountryFlag({ country, className }: { country: string; className?: string }) {
  const url = flagUrl(country);
  const box = cn(
    'inline-block h-3.5 w-5.25 shrink-0 rounded-[3px] shadow-[0_0_0_1px_var(--color-border)]',
    className,
  );
  if (!url) return <span aria-hidden="true" className={cn(box, 'bg-muted')} />;
  return (
    <img
      src={url}
      alt=""
      aria-hidden="true"
      loading="lazy"
      decoding="async"
      className={cn(box, 'bg-muted object-cover')}
    />
  );
}
