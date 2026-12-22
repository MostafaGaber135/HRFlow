// PDF and Excel downloads of the report on screen, in the page's language (needs rp.export).
import type { ReportFormat } from '@hrflow/shared';
import { ArrowDownToLine } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { notify } from '@/components/ui/toast';
import { useErrorText } from '@/lib/use-error-text';
import { useExportReport, type ReportFilters } from '../api/reports-api';

const FORMATS: readonly { format: ReportFormat; label: string }[] = [
  { format: 'pdf', label: 'PDF' },
  { format: 'xlsx', label: 'Excel' },
];

interface ExportButtonsProps {
  filters: ReportFilters;
  period: { from: string; to: string } | undefined;
}

export function ExportButtons({ filters, period }: ExportButtonsProps) {
  const { t } = useTranslation(['reports', 'errors']);
  const errorText = useErrorText();
  const { locale } = useLocale();
  const exporting = useExportReport();
  const download = (format: ReportFormat) => {
    if (!period) return;
    const fileName = `attendance-report-${period.from}-${period.to}.${format}`;
    notify.info(t('preparing'), fileName);
    exporting.mutate(
      { filters, format, locale, fileName },
      {
        onSuccess: () => {
          notify.success(t('fileReady'), fileName);
        },
        onError: (error) => {
          notify.danger(errorText(error));
        },
      },
    );
  };
  return (
    <div className="flex gap-3">
      {FORMATS.map(({ format, label }) => (
        <Button
          key={format}
          variant="outline"
          disabled={!period || exporting.isPending}
          onClick={() => {
            download(format);
          }}
        >
          <Icon icon={ArrowDownToLine} />
          {label}
        </Button>
      ))}
    </div>
  );
}
