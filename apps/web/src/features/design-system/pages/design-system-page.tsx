// /design-system: live gallery of every primitive in the current language and theme, with working overlays.
// Use it to review components by hand; the per-component replica pages are what the visual tests diff.
import { Link } from '@tanstack/react-router';
import { Ellipsis, Moon, Pencil, Plus, Sun, Trash2, UserX } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { useTheme } from '@/app/providers/theme-provider';
import { SplashScreen } from '@/components/hr/splash-screen';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { DropdownMenu } from '@/components/ui/dropdown-menu';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { Progress } from '@/components/ui/progress';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { notify } from '@/components/ui/toast';
import type { AppLocale } from '@/i18n';
import { BadgesPreview } from '../components/previews/badges-preview';
import { ButtonsPreview } from '../components/previews/buttons-preview';
import { DataTablePreview } from '../components/previews/data-table-preview';
import { InputsPreview } from '../components/previews/inputs-preview';
import { SidebarPreview } from '../components/previews/sidebar-preview';
import { ToastPreview } from '../components/previews/toast-preview';
import { OtpDemo } from '../components/otp-demo';
import { PREVIEW_CATALOG } from '../preview-catalog';

const SAMPLE_USED_DAYS = 7;
const SAMPLE_ALLOWANCE_DAYS = 21;

function PageHeader() {
  const { t } = useTranslation('designSystem');
  const { t: tCommon } = useTranslation();
  const { locale, setLocale } = useLocale();
  const { theme, toggleTheme } = useTheme();
  const languages = [
    { value: 'ar', label: tCommon('languageArabic') },
    { value: 'en', label: tCommon('languageEnglish') },
  ] as const;
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="m-0 text-title-lg">{t('title')}</h1>
        <p className="m-0 text-body text-ink-muted">{t('subtitle')}</p>
      </div>
      <div className="flex items-center gap-2">
        <SegmentedControl<AppLocale>
          label={t('language')}
          value={locale}
          options={languages}
          onValueChange={setLocale}
        />
        <IconButton
          label={theme === 'dark' ? tCommon('themeLight') : tCommon('themeDark')}
          onClick={toggleTheme}
        >
          <Icon icon={theme === 'dark' ? Sun : Moon} />
        </IconButton>
      </div>
    </header>
  );
}

function useOverlayDemoState() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  return { dialogOpen, setDialogOpen, drawerOpen, setDrawerOpen };
}

type OverlayDemoState = ReturnType<typeof useOverlayDemoState>;

function RowMenuDemo({ onDeactivate }: { onDeactivate: () => void }) {
  const { t } = useTranslation('designSystem');
  const menuItems = [
    { key: 'edit', label: t('edit'), icon: Pencil, onSelect: () => undefined },
    {
      key: 'deactivate',
      label: t('deactivate'),
      icon: Trash2,
      tone: 'danger' as const,
      onSelect: onDeactivate,
    },
  ];
  return (
    <DropdownMenu
      items={menuItems}
      trigger={
        <IconButton label={t('rowMenu')}>
          <Icon icon={Ellipsis} />
        </IconButton>
      }
    />
  );
}

function ViewAndProgressDemo() {
  const { t } = useTranslation('designSystem');
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const options = [
    { value: 'chart', label: t('chart') },
    { value: 'table', label: t('table') },
  ] as const;
  return (
    <>
      <SegmentedControl label={t('view')} value={view} onValueChange={setView} options={options} />
      <div className="w-60">
        <Progress
          value={SAMPLE_USED_DAYS}
          max={SAMPLE_ALLOWANCE_DAYS}
          label={t('annualLeaveUsed')}
        />
      </div>
    </>
  );
}

function OverlayTriggers({ state }: { state: OverlayDemoState }) {
  const { t } = useTranslation('designSystem');
  const openDialog = () => {
    state.setDialogOpen(true);
  };
  const openDrawer = () => {
    state.setDrawerOpen(true);
  };
  const showToast = () => {
    notify.success(t('toastTitle'), t('toastBody'));
  };
  return (
    <CardBody className="flex flex-wrap items-center gap-3">
      <Button variant="outline" onClick={openDialog}>
        {t('openDialog')}
      </Button>
      <Button variant="outline" onClick={openDrawer}>
        <Icon icon={Plus} />
        {t('openDrawer')}
      </Button>
      <Button variant="outline" onClick={showToast}>
        {t('showToast')}
      </Button>
      <RowMenuDemo onDeactivate={openDialog} />
      <ViewAndProgressDemo />
    </CardBody>
  );
}

function OverlayWindows({ state }: { state: OverlayDemoState }) {
  const { t } = useTranslation('designSystem');
  const { t: tCommon } = useTranslation();
  const closeDrawer = () => {
    state.setDrawerOpen(false);
  };
  return (
    <>
      <ConfirmDialog
        open={state.dialogOpen}
        onOpenChange={state.setDialogOpen}
        icon={UserX}
        title={t('dialogTitle')}
        description={t('dialogBody')}
        cancelLabel={tCommon('cancel')}
        confirmLabel={t('dialogConfirm')}
        confirmVariant="destructive"
        onConfirm={() => {
          state.setDialogOpen(false);
        }}
      />
      <Drawer
        open={state.drawerOpen}
        onOpenChange={state.setDrawerOpen}
        title={t('drawerTitle')}
        closeLabel={tCommon('close')}
        footer={
          <>
            <Button variant="outline" onClick={closeDrawer}>
              {tCommon('cancel')}
            </Button>
            <Button onClick={closeDrawer}>{t('save')}</Button>
          </>
        }
      >
        <p className="m-0 text-ink-muted">{t('drawerBody')}</p>
      </Drawer>
    </>
  );
}

function OverlayDemos() {
  const { t } = useTranslation('designSystem');
  const state = useOverlayDemoState();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('overlays')}</CardTitle>
      </CardHeader>
      <OverlayTriggers state={state} />
      <OverlayWindows state={state} />
    </Card>
  );
}

function ReferenceLinks() {
  const { t } = useTranslation('designSystem');
  return (
    <nav aria-label={t('references')} className="mb-6 flex flex-wrap gap-2">
      {PREVIEW_CATALOG.map((entry) => (
        <Button key={entry.slug} variant="ghost" size="sm" asChild>
          <Link to="/design-system/$slug" params={{ slug: entry.slug }}>
            {entry.title}
          </Link>
        </Button>
      ))}
    </nav>
  );
}

export function DesignSystemPage() {
  return (
    <main className="mx-auto max-w-360 p-8 max-sm:p-3.5">
      <PageHeader />
      <ReferenceLinks />
      <div className="grid gap-5">
        <OverlayDemos />
        <OtpDemo />
        <div dir="ltr" className="grid gap-5">
          <ButtonsPreview />
          <InputsPreview />
          <BadgesPreview />
          <DataTablePreview />
          <ToastPreview />
          <SidebarPreview />
          <SplashScreen area />
        </div>
      </div>
    </main>
  );
}
