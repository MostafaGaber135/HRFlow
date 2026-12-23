// Screen 18, Roles & permissions (Company Admin, needs 'pp.roles'): the page header with Discard / Save changes
// while there are unsaved edits, the permission matrix card, and its loading, empty and error states.
import { RotateCw, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/hr/empty-state';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { notify } from '@/components/ui/toast';
import { useUnsavedChanges } from '@/features/unsaved-changes/use-unsaved-changes';
import { ApiRequestError } from '@/lib/api-client';
import { useRoles, useSaveRolePermissions } from '../api/roles-api';
import { PermissionMatrix, PermissionMatrixSkeleton } from '../components/permission-matrix';
import { usePermissionDraft, type PermissionDraft } from '../hooks/use-permission-draft';

type SaveErrorKey = 'ROLE_LOCKED' | 'FORBIDDEN' | 'GENERIC';

function saveErrorKey(error: unknown): SaveErrorKey {
  const code = error instanceof ApiRequestError ? error.code : undefined;
  return code === 'ROLE_LOCKED' || code === 'FORBIDDEN' ? code : 'GENERIC';
}

function PageHeader({
  draft,
  saving,
  onSave,
}: {
  draft: PermissionDraft;
  saving: boolean;
  onSave: () => void;
}) {
  const { t } = useTranslation('roles');
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-4 max-phone:mb-3.5">
      <div>
        <h1 className="m-0 text-title-lg max-phone:text-title-phone">{t('title')}</h1>
        <p className="m-0 mt-0.5 text-body-sm text-ink-muted">{t('subtitle')}</p>
      </div>
      {draft.dirty && (
        <div className="flex gap-2">
          <Button variant="ghost" disabled={saving} onClick={draft.reset}>
            {t('discard')}
          </Button>
          <Button disabled={saving} onClick={onSave}>
            {t('save')}
          </Button>
        </div>
      )}
    </div>
  );
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation(['table', 'common']);
  return (
    <EmptyState
      tone="error"
      icon={TriangleAlert}
      title={t('errorTitle')}
      description={t('errorBody')}
      action={
        <Button variant="outline" size="sm" onClick={onRetry}>
          <Icon icon={RotateCw} />
          {t('common:retry')}
        </Button>
      }
    />
  );
}

function useSaveHandler(draft: PermissionDraft) {
  const { t } = useTranslation(['roles', 'errors']);
  const save = useSaveRolePermissions();
  const onSave = () => {
    if (!draft.changes) return;
    save.mutate(draft.changes, {
      onSuccess: () => {
        draft.reset();
        notify.success(t('roles:saved'));
      },
      onError: (error) => {
        notify.danger(t(`errors:${saveErrorKey(error)}`));
      },
    });
  };
  return { onSave, saving: save.isPending };
}

export function RolesPermissionsPage() {
  const { t } = useTranslation('roles');
  const roles = useRoles();
  const draft = usePermissionDraft(roles.data ?? []);
  const { onSave, saving } = useSaveHandler(draft);
  useUnsavedChanges(draft.dirty);
  return (
    <div className="mx-auto max-w-narrow">
      <PageHeader draft={draft} saving={saving} onSave={onSave} />
      <Card className="overflow-hidden">
        {roles.isPending ? (
          <PermissionMatrixSkeleton />
        ) : roles.isError ? (
          <LoadError onRetry={() => void roles.refetch()} />
        ) : roles.data.length === 0 ? (
          <EmptyState icon={ShieldCheck} title={t('emptyTitle')} description={t('emptyBody')} />
        ) : (
          <PermissionMatrix roles={roles.data} draft={draft} saving={saving} />
        )}
      </Card>
    </div>
  );
}
