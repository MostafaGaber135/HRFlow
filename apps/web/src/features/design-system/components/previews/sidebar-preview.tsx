// Replica of docs/design/components/Sidebar/preview.html: employee nav, manager nav with a count and a
// hovered item, and the collapsed 72px rail — one Arabic pane above one English pane.
import {
  ChartNoAxesColumn,
  Check,
  FileText,
  House,
  LayoutDashboard,
  Plus,
  Users,
} from 'lucide-react';
import { NavItem, NavLabel, Sidebar, SidebarBrand } from '@/components/ui/sidebar';
import type { AppLocale } from '@/i18n';
import type { SampleCopy } from '../../sample-copy';
import { PaneCaption, PreviewPane, PreviewRow } from '../preview-frame';

const APPROVALS_PENDING = 5;
const FRAME = 'h-82.5 rounded-lg border border-border';
/** Static stand-in for :hover, which the reference fakes with an inline style. */
const HOVERED = 'bg-muted text-ink';

function ManagerItems({ copy, collapsed }: { copy: SampleCopy; collapsed: boolean }) {
  return (
    <>
      {collapsed ? null : <NavLabel>{copy.overview}</NavLabel>}
      <NavItem icon={LayoutDashboard} label={copy.dashboard} />
      <NavItem icon={Check} label={copy.approvals} active count={APPROVALS_PENDING} />
      <NavItem
        icon={Users}
        label={copy.teamAttendance}
        className={collapsed ? undefined : HOVERED}
      />
      <NavItem icon={ChartNoAxesColumn} label={copy.reports} />
    </>
  );
}

function SidebarTrio({ copy }: { copy: SampleCopy }) {
  return (
    <>
      <PreviewRow className="items-start gap-4">
        <Sidebar className={`${FRAME} w-55`}>
          <SidebarBrand name="HRFlow" />
          <NavItem icon={House} label={copy.home} active />
          <NavItem icon={Plus} label={copy.requestLeave} />
          <NavItem icon={FileText} label={copy.myRequests} />
        </Sidebar>
        <Sidebar className={`${FRAME} w-55`}>
          <SidebarBrand name="HRFlow" />
          <ManagerItems copy={copy} collapsed={false} />
        </Sidebar>
        <Sidebar collapsed className={FRAME}>
          <SidebarBrand name="HRFlow" />
          <ManagerItems copy={copy} collapsed />
        </Sidebar>
      </PreviewRow>
      <PaneCaption>{copy.sidebarCaption}</PaneCaption>
    </>
  );
}

const PANES: readonly { locale: AppLocale; className?: string }[] = [
  { locale: 'ar' },
  { locale: 'en', className: 'mt-4' },
];

export function SidebarPreview() {
  return (
    <>
      {PANES.map((pane) => (
        <PreviewPane
          key={pane.locale}
          locale={pane.locale}
          className={pane.className}
          render={(_locale, copy) => <SidebarTrio copy={copy} />}
        />
      ))}
    </>
  );
}
