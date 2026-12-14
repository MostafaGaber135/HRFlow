// Server state for the roles & permissions matrix: useRoles() reads GET /api/roles and useSaveRolePermissions()
// sends PUT /api/roles/permissions, then refreshes the session so the signed-in user's own menu follows.
import { roleListSchema, type RoleSummary, type UpdateRolePermissionsInput } from '@hrflow/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { refreshSession } from '@/features/auth/api/auth-api';
import { apiRequest } from '@/lib/api-client';

export const ROLES_QUERY_KEY = ['roles'] as const;

export function useRoles() {
  return useQuery({
    queryKey: ROLES_QUERY_KEY,
    queryFn: () => apiRequest('/roles', { schema: roleListSchema }),
  });
}

export function useSaveRolePermissions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateRolePermissionsInput) =>
      apiRequest('/roles/permissions', { method: 'PUT', body: input, schema: roleListSchema }),
    onSuccess: async (roles: RoleSummary[]) => {
      queryClient.setQueryData(ROLES_QUERY_KEY, roles);
      await refreshSession();
    },
  });
}
