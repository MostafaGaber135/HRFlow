// Password field with an eye button at its inline end that shows or hides what was typed.
// <PasswordInput {...control} {...register('password')} icon={Lock} autoComplete="current-password" />
import { Eye, EyeOff, type LucideIcon } from 'lucide-react';
import { useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { Icon } from './icon';
import { Input, InputWithIcon } from './input';

type PasswordInputProps = Omit<ComponentProps<'input'>, 'type' | 'dir'> & { icon?: LucideIcon };

export function PasswordInput({ icon, className, disabled, ...props }: PasswordInputProps) {
  const { t } = useTranslation('common');
  const [shown, setShown] = useState(false);
  const inputProps = {
    ...props,
    disabled,
    type: shown ? 'text' : 'password',
    dir: 'ltr',
    spellCheck: false,
    autoCapitalize: 'none',
    // Passwords read left to right in Arabic too, so room for the eye goes by the page's direction, not the input's.
    className: cn(
      'pr-10 coarse:pr-11 rtl:pl-10 coarse:rtl:pl-11',
      icon ? 'rtl:pr-9.5' : 'rtl:pr-3',
      className,
    ),
  };
  return (
    <div className="relative">
      {icon ? <InputWithIcon {...inputProps} icon={icon} /> : <Input {...inputProps} />}
      <button
        type="button"
        aria-label={t('showPassword')}
        aria-pressed={shown}
        disabled={disabled}
        onClick={() => {
          setShown((value) => !value);
        }}
        className="absolute end-0 top-0 grid h-full w-10 coarse:w-11 cursor-pointer place-items-center rounded-md border-0 bg-transparent p-0 text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed"
      >
        <Icon icon={shown ? EyeOff : Eye} />
      </button>
    </div>
  );
}
