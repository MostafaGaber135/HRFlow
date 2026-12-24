// Page tabs on Radix Tabs: a row of labels with a line under the open one; arrow keys move between them.
// <Tabs label="Reports" value={tab} onValueChange={setTab} tabs={[{ value, label }]}><TabPanel value="a">…</TabPanel></Tabs>.
import { Tabs as RadixTabs } from 'radix-ui';
import type { ReactNode } from 'react';
import { useLocale } from '@/app/providers/locale-provider';

interface TabsProps<Value extends string> {
  label: string;
  value: Value;
  tabs: readonly { value: Value; label: string }[];
  onValueChange: (value: Value) => void;
  children: ReactNode;
}

const TAB_CLASS =
  '-mb-px h-10 coarse:h-11 flex-none cursor-pointer border-0 border-b-2 border-transparent bg-transparent px-3 text-body font-semibold text-ink-muted hover:text-ink data-[state=active]:border-primary data-[state=active]:text-primary focus-visible:rounded-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring';

export function Tabs<Value extends string>(props: TabsProps<Value>) {
  const { label, value, tabs, onValueChange, children } = props;
  const { dir } = useLocale();
  return (
    <RadixTabs.Root
      dir={dir}
      value={value}
      onValueChange={(next) => {
        const tab = tabs.find((candidate) => candidate.value === next);
        if (tab) onValueChange(tab.value);
      }}
    >
      <RadixTabs.List
        aria-label={label}
        className="mb-5 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border max-phone:mb-3.5"
      >
        {tabs.map((tab) => (
          <RadixTabs.Trigger key={tab.value} value={tab.value} className={TAB_CLASS}>
            {tab.label}
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
      {children}
    </RadixTabs.Root>
  );
}

export function TabPanel({ value, children }: { value: string; children: ReactNode }) {
  return (
    <RadixTabs.Content
      value={value}
      className="grid content-start gap-5 rounded-sm max-phone:gap-3.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring [&>*]:min-w-0"
    >
      {children}
    </RadixTabs.Content>
  );
}
