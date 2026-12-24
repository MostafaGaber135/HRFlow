// Company settings › Departments (co.set): every department with its Arabic and English name and head count, renamed
// in place, deleted after a confirmation that says how many people will be left without a department, and added at
// the end. Changes are saved at once, apart from the settings form's Save button.
import type { DepartmentRow } from '@hrflow/shared';
import { Pencil, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { useShownNames } from '@/features/demo/use-shown-names';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { RequiredLegend } from '@/components/ui/required-legend';
import { Skeleton } from '@/components/ui/skeleton';
import { notify } from '@/components/ui/toast';
import { useErrorText } from '@/lib/use-error-text';
import {
  useAddDepartment,
  useDeleteDepartment,
  useDepartments,
  useRenameDepartment,
} from '../api/departments-api';
import { DepartmentNameFields } from './department-name-fields';
import { SettingsCard } from './settings-card';

function useFailure() {
  const errorText = useErrorText();
  return (error: unknown) => notify.danger(errorText(error));
}

/** People still in the department are left without one: the dialog has just said so. */
function useRemoveRow(row: DepartmentRow) {
  const { t } = useTranslation('settings');
  const remove = useDeleteDepartment();
  const failed = useFailure();
  return () => {
    remove.mutate(
      { id: row.id, unassign: row.employees > 0 },
      { onSuccess: () => notify.success(t('departmentDeleted')), onError: failed },
    );
  };
}

function DeleteDepartment({ row, name }: { row: DepartmentRow; name: string }) {
  const { t } = useTranslation('settings');
  const [open, setOpen] = useState(false);
  const remove = useRemoveRow(row);
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        iconOnly
        aria-label={t('deleteDepartment', { name })}
        onClick={() => {
          setOpen(true);
        }}
      >
        <Trash2 aria-hidden="true" />
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        icon={Trash2}
        title={t('deleteDepartmentTitle', { name })}
        description={
          row.employees
            ? t('deleteDepartmentInUse', { count: row.employees })
            : t('deleteDepartmentEmpty')
        }
        cancelLabel={t('cancelDepartment')}
        confirmLabel={t('deleteDepartmentAction')}
        confirmVariant="destructive"
        onConfirm={remove}
      />
    </>
  );
}

function RenameDepartment({ row, onDone }: { row: DepartmentRow; onDone: () => void }) {
  const { t } = useTranslation('settings');
  const rename = useRenameDepartment();
  const failed = useFailure();
  return (
    <li className="py-2.5">
      <DepartmentNameFields
        inline
        autoFocus
        initial={{ nameAr: row.name.ar, nameEn: row.name.en }}
        saveLabel={t('saveDepartment')}
        pending={rename.isPending}
        onCancel={onDone}
        onSave={(names) => {
          rename.mutate(
            { id: row.id, ...names },
            {
              onSuccess: () => {
                notify.success(t('departmentRenamed'));
                onDone();
              },
              onError: failed,
            },
          );
        }}
      />
    </li>
  );
}

function DepartmentItem({ row }: { row: DepartmentRow }) {
  const { t } = useTranslation('settings');
  const { locale } = useLocale();
  const shown = useShownNames();
  const [editing, setEditing] = useState(false);
  const renameButton = useRef<HTMLButtonElement>(null);
  // After Save or Cancel the pencil is back, and so is the focus; not when the list first appears.
  const renamed = useRef(false);
  useEffect(() => {
    if (editing) renamed.current = true;
    else if (renamed.current) renameButton.current?.focus();
  }, [editing]);
  const name = row.name[locale];
  if (editing)
    return (
      <RenameDepartment
        row={row}
        onDone={() => {
          setEditing(false);
        }}
      />
    );
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className="grid min-w-0 flex-1">
        <b className="truncate text-ui font-medium">{name}</b>
        <small className="truncate text-caption text-ink-muted">
          {/* Its own direction, or an Arabic name lands between the count and "people" (BUG-C6). */}
          {shown.both ? (
            <>
              <bdi>{locale === 'ar' ? row.name.en : row.name.ar}</bdi> ·{' '}
            </>
          ) : null}
          {t('departmentPeople', { count: row.employees })}
        </small>
      </span>
      <Button
        ref={renameButton}
        size="sm"
        variant="ghost"
        iconOnly
        aria-label={t('renameDepartment', { name })}
        onClick={() => {
          setEditing(true);
        }}
      >
        <Pencil aria-hidden="true" />
      </Button>
      <DeleteDepartment row={row} name={name} />
    </li>
  );
}

function AddDepartment() {
  const { t } = useTranslation('settings');
  const add = useAddDepartment();
  const failed = useFailure();
  // A new key empties the fields after each department added.
  const [round, setRound] = useState(0);
  return (
    <DepartmentNameFields
      key={round}
      inline
      saveLabel={t('addDepartment')}
      pending={add.isPending}
      onSave={(names) => {
        add.mutate(names, {
          onSuccess: () => {
            notify.success(t('departmentAdded'));
            setRound((now) => now + 1);
          },
          onError: failed,
        });
      }}
    />
  );
}

function DepartmentList({ rows }: { rows: readonly DepartmentRow[] }) {
  const { t } = useTranslation('settings');
  if (rows.length === 0)
    return <p className="m-0 text-body-sm text-ink-muted">{t('noDepartmentsYet')}</p>;
  return (
    <ul aria-label={t('departments')} className="m-0 list-none divide-y divide-border p-0">
      {rows.map((row) => (
        <DepartmentItem key={row.id} row={row} />
      ))}
    </ul>
  );
}

export function DepartmentsCard() {
  const { t } = useTranslation('settings');
  const query = useDepartments();
  return (
    <SettingsCard title={t('departments')}>
      <p className="m-0 text-body-sm text-ink-muted">{t('departmentsHelp')}</p>
      {query.data ? <DepartmentList rows={query.data} /> : null}
      {query.isPending ? <Skeleton className="h-24 w-full rounded-md" /> : null}
      {query.isError ? (
        <p role="alert" className="m-0 text-body-sm text-danger">
          {t('departmentsError')}
        </p>
      ) : null}
      <RequiredLegend />
      <AddDepartment />
    </SettingsCard>
  );
}
