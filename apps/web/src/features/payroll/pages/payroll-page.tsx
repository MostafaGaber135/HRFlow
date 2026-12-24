// Payroll (payroll.view), in tabs: the months with their runs, salaries, and how pay is worked out.
import { Info } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/hr/page-header';
import { Note } from '@/components/ui/note';
import { TabPanel, Tabs } from '@/components/ui/tabs';
import { useIsDemo } from '@/features/demo/use-is-demo';
import { PeopleTab } from '../components/people-tab';
import { RunsTab } from '../components/runs-tab';
import { SettingsTab } from '../components/settings-tab';

const TABS = ['runs', 'people', 'settings'] as const;

export function DemoNote() {
  const { t } = useTranslation('payroll');
  return useIsDemo() ? (
    <Note tone="info" icon={Info} className="mb-5 max-phone:mb-3.5">
      {t('demoNote')}
    </Note>
  ) : null;
}

export function PayrollPage() {
  const { t } = useTranslation('payroll');
  const [tab, setTab] = useState<(typeof TABS)[number]>('runs');
  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      <DemoNote />
      <Tabs
        label={t('title')}
        value={tab}
        onValueChange={setTab}
        tabs={TABS.map((value) => ({ value, label: t(`tabs.${value}`) }))}
      >
        <TabPanel value="runs">
          <RunsTab />
        </TabPanel>
        <TabPanel value="people">
          <PeopleTab />
        </TabPanel>
        <TabPanel value="settings">
          <SettingsTab />
        </TabPanel>
      </Tabs>
    </>
  );
}
