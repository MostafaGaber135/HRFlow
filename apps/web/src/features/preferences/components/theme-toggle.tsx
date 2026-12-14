// Moon / sun button that switches data-theme on <html> between light and dark (persisted by ThemeProvider).
// Its label names the mode it switches to.
import { Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/app/providers/theme-provider';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';

export function ThemeToggle() {
  const { t } = useTranslation();
  const { theme, toggleTheme } = useTheme();
  const label = theme === 'dark' ? t('themeLight') : t('themeDark');
  return (
    <IconButton label={label} title={label} onClick={toggleTheme}>
      <Icon icon={theme === 'dark' ? Sun : Moon} />
    </IconButton>
  );
}
