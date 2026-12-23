// The two names of a department, Arabic (required) and English (optional, takes the Arabic one when empty), with
// Save and an optional Cancel. Used to add and rename departments in Company settings and in the employee drawer.
import { departmentInputSchema, type DepartmentInput } from '@hrflow/shared';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useUnsavedChanges } from '@/features/unsaved-changes/use-unsaved-changes';
import { cn } from '@/lib/cn';

interface DepartmentNameFieldsProps {
  initial?: DepartmentInput;
  saveLabel: string;
  pending: boolean;
  onSave: (names: DepartmentInput) => void;
  onCancel?: () => void;
  /** Side by side in a settings row; stacked in a narrow list. */
  inline?: boolean;
  /** Opened by a button (Rename): the first name takes the focus. */
  autoFocus?: boolean;
}

const NO_NAMES: DepartmentInput = { nameAr: '', nameEn: '' };

interface NameActionsProps {
  saveLabel: string;
  disabled: boolean;
  onSave: () => void;
  onCancel: (() => void) | undefined;
}

function NameActions({ saveLabel, disabled, onSave, onCancel }: NameActionsProps) {
  const { t } = useTranslation('settings');
  return (
    <div className="flex gap-2">
      <Button size="sm" disabled={disabled} onClick={onSave}>
        {saveLabel}
      </Button>
      {onCancel ? (
        <Button size="sm" variant="ghost" onClick={onCancel}>
          {t('cancelDepartment')}
        </Button>
      ) : null}
    </div>
  );
}

export function DepartmentNameFields(props: DepartmentNameFieldsProps) {
  const { initial = NO_NAMES, saveLabel, pending, onSave, onCancel, inline, autoFocus } = props;
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) first.current?.focus();
  }, [autoFocus]);
  const { t } = useTranslation(['common', 'settings']);
  const [names, setNames] = useState(initial);
  const valid = departmentInputSchema.safeParse(names).success;
  useUnsavedChanges(names.nameAr !== initial.nameAr || names.nameEn !== initial.nameEn);
  const set = (key: keyof DepartmentInput) => (event: { target: { value: string } }) => {
    setNames((now) => ({ ...now, [key]: event.target.value }));
  };
  return (
    <div
      className={cn(
        'grid w-full gap-2 text-start',
        inline && 'grid-cols-[1fr_1fr_auto] items-center max-phone:grid-cols-1',
      )}
    >
      <Input
        ref={first}
        aria-label={t('departmentNameAr')}
        aria-required
        placeholder={t('requiredPlaceholder', { label: t('departmentNameAr') })}
        value={names.nameAr}
        onChange={set('nameAr')}
      />
      <Input
        aria-label={t('departmentNameEn')}
        placeholder={t('departmentNameEn')}
        dir="ltr"
        value={names.nameEn}
        onChange={set('nameEn')}
      />
      <NameActions
        saveLabel={saveLabel}
        disabled={!valid || pending}
        onSave={() => {
          onSave(names);
        }}
        onCancel={onCancel}
      />
    </div>
  );
}
