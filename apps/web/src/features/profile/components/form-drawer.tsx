// A side drawer around one short form, with Cancel and its submit button in the footer.
import { useId, type BaseSyntheticEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { RequiredLegend } from '@/components/ui/required-legend';
import { Drawer } from '@/components/ui/drawer';

interface FormDrawerProps {
  title: string;
  submitLabel: string;
  pending: boolean;
  onSubmit: (event: BaseSyntheticEvent) => Promise<void>;
  onClose: () => void;
  children: ReactNode;
}

export function FormDrawer(props: FormDrawerProps) {
  const { title, submitLabel, pending, onSubmit, onClose, children } = props;
  const { t } = useTranslation('common');
  const formId = useId();
  const footer = (
    <>
      <Button variant="ghost" onClick={onClose}>
        {t('cancel')}
      </Button>
      <Button type="submit" form={formId} disabled={pending}>
        {submitLabel}
      </Button>
    </>
  );
  return (
    <Drawer
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={title}
      closeLabel={t('close')}
      footer={footer}
    >
      <form
        id={formId}
        noValidate
        className="grid gap-4"
        onSubmit={(event) => void onSubmit(event)}
      >
        <RequiredLegend />
        {children}
      </form>
    </Drawer>
  );
}
