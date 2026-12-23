// "Create department" inside an empty department list: two names and Save, for people who manage the company
// (co.set). The new department is picked at once.
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { useCan } from '@/features/authorization/can';
import { useAddDepartment } from '@/features/settings/api/departments-api';
import type { DepartmentInput } from '@hrflow/shared';
import { DepartmentNameFields } from '@/features/settings/components/department-name-fields';
import { useErrorText } from '@/lib/use-error-text';

/** Adding a department from a form's list (co.set); the new one is handed back to be picked. */
export function useCreateDepartment() {
  const { t } = useTranslation('common');
  const errorText = useErrorText();
  const allowed = useCan('co.set');
  const add = useAddDepartment();
  const create = (names: DepartmentInput, onCreated: (id: string) => void) => {
    // Awaited rather than per-call callbacks: once the list has the new department, what asked for it may be gone,
    // and React Query skips the callbacks of a component that is no longer on screen.
    add.mutateAsync(names).then(
      (department) => {
        notify.success(t('departmentCreated'));
        onCreated(department.id);
      },
      (error: unknown) => notify.danger(errorText(error)),
    );
  };
  return { allowed, create, pending: add.isPending };
}

export function CreateDepartment({ onCreated }: { onCreated: (id: string) => void }) {
  const { t } = useTranslation('common');
  const { allowed, create, pending } = useCreateDepartment();
  const [open, setOpen] = useState(false);
  if (!allowed) return null;
  if (!open)
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          setOpen(true);
        }}
      >
        <Plus aria-hidden="true" />
        {t('createDepartment')}
      </Button>
    );
  return (
    <DepartmentNameFields
      saveLabel={t('createDepartment')}
      pending={pending}
      onSave={(names) => {
        create(names, onCreated);
      }}
    />
  );
}
