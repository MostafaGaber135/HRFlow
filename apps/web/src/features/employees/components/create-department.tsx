// "Create department" inside an empty department list: two names and Save, for people who manage the company
// (co.set). The new department is picked at once.
import { departmentInputSchema, departmentSchema, type DepartmentSummary } from '@hrflow/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { notify } from '@/components/ui/toast';
import { useCan } from '@/features/authorization/can';
import { apiRequest } from '@/lib/api-client';
import { errorKey } from '@/lib/known-error';
import { EMPLOYEES_KEY } from '../api/employees-api';

function useCreateDepartment(onCreated: (department: DepartmentSummary) => void) {
  const { t } = useTranslation(['common', 'errors']);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: DepartmentNames) =>
      apiRequest('/departments', { method: 'POST', body, schema: departmentSchema }),
    onSuccess: async (department) => {
      await queryClient.invalidateQueries({ queryKey: [...EMPLOYEES_KEY, 'form-options'] });
      notify.success(t('departmentCreated'));
      onCreated(department);
    },
    onError: (error) => notify.danger(t(`errors:${errorKey(error)}`)),
  });
}

export function CreateDepartment({ onCreated }: { onCreated: (id: string) => void }) {
  const { t } = useTranslation('common');
  const allowed = useCan('co.set');
  const [open, setOpen] = useState(false);
  const create = useCreateDepartment((department) => {
    onCreated(department.id);
  });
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
    <DepartmentNameForm
      pending={create.isPending}
      onSave={(names) => {
        create.mutate(names);
      }}
    />
  );
}

type DepartmentNames = { nameAr: string; nameEn: string };

interface NameFormProps {
  pending: boolean;
  onSave: (names: DepartmentNames) => void;
}

function DepartmentNameForm({ pending, onSave }: NameFormProps) {
  const { t } = useTranslation('common');
  const [names, setNames] = useState<DepartmentNames>({ nameAr: '', nameEn: '' });
  const valid = departmentInputSchema.safeParse(names).success;
  return (
    <div className="grid w-full gap-2 text-start">
      <Input
        aria-label={t('departmentNameAr')}
        placeholder={t('departmentNameAr')}
        value={names.nameAr}
        onChange={(event) => {
          setNames((now) => ({ ...now, nameAr: event.target.value }));
        }}
      />
      <Input
        aria-label={t('departmentNameEn')}
        placeholder={t('departmentNameEn')}
        dir="ltr"
        value={names.nameEn}
        onChange={(event) => {
          setNames({ ...names, nameEn: event.target.value });
        }}
      />
      <Button
        size="sm"
        disabled={!valid || pending}
        onClick={() => {
          onSave(names);
        }}
      >
        {t('createDepartment')}
      </Button>
    </div>
  );
}
