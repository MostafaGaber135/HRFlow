// Calls and server state of the profile page. Changes that other screens show (name, picture) update the session
// or refetch the lists; a new password or "sign out of other devices" answers with a new session for this one.
import {
  activeSessionListSchema,
  AVATAR_FIELD,
  avatarIndexSchema,
  otpChallengeSchema,
  profileSchema,
  sessionSchema,
  type EmailChangeInput,
  type OtpCheckInput,
  type PasswordChangeInput,
  type PreferencesInput,
  type ProfileInput,
  type Session,
  type StepUpProof,
  type StepUpRequest,
} from '@hrflow/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSessionStore } from '@/features/auth/session-store';
import { apiDownload, apiRequest } from '@/lib/api-client';

const PROFILE_KEY = ['profile'] as const;
const SESSIONS_KEY = ['active-sessions'] as const;
const PICTURES_KEY = ['avatars'] as const;
const SESSIONS_PATH = '/auth/sessions';
const SESSIONS_REFRESH_MILLISECONDS = 10_000;

export function useProfile() {
  return useQuery({
    queryKey: PROFILE_KEY,
    queryFn: () => apiRequest('/me', { schema: profileSchema }),
  });
}

export function useSaveProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ProfileInput) =>
      apiRequest('/me', { method: 'PATCH', body, schema: profileSchema }),
    onSuccess: (profile) => {
      useSessionStore.getState().updateUser({ name: profile.name });
      void queryClient.invalidateQueries();
    },
  });
}

export function useSavePreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: PreferencesInput) =>
      apiRequest('/me/preferences', { method: 'PATCH', body }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: PROFILE_KEY }),
  });
}

export function useActiveSessions() {
  return useQuery({
    queryKey: SESSIONS_KEY,
    queryFn: () => apiRequest(SESSIONS_PATH, { schema: activeSessionListSchema }),
    // A sign-in elsewhere shows up without a reload: this list is where people look for one they do not know.
    staleTime: 0,
    refetchOnWindowFocus: 'always',
    refetchInterval: SESSIONS_REFRESH_MILLISECONDS,
  });
}

function useSessionRenewed() {
  const queryClient = useQueryClient();
  const setSession = useSessionStore((state) => state.setSession);
  return (session: Session) => {
    setSession(session);
    void queryClient.invalidateQueries({ queryKey: SESSIONS_KEY });
  };
}

/** Checks the password and mails a code for one change to the account's own address. */
export function requestStepUp(body: StepUpRequest) {
  return apiRequest('/auth/step-up', { method: 'POST', body, schema: otpChallengeSchema });
}

/** Resolves with a new session for this device; the others are signed out. */
export function useSignOutOthers() {
  const renewed = useSessionRenewed();
  return async (stepUp: StepUpProof) => {
    const session = await apiRequest(`${SESSIONS_PATH}/sign-out-others`, {
      method: 'POST',
      body: { stepUp },
      schema: sessionSchema,
    });
    renewed(session);
  };
}

export function useSignOutDevice() {
  const queryClient = useQueryClient();
  return async (sessionId: string, stepUp: StepUpProof) => {
    await apiRequest(`${SESSIONS_PATH}/${sessionId}/sign-out`, {
      method: 'POST',
      body: { stepUp },
    });
    await queryClient.invalidateQueries({ queryKey: SESSIONS_KEY });
  };
}

export function useChangePassword() {
  const renewed = useSessionRenewed();
  return async (body: PasswordChangeInput) => {
    renewed(
      await apiRequest('/auth/password/change', { method: 'POST', body, schema: sessionSchema }),
    );
  };
}

export function requestEmailChange(body: EmailChangeInput) {
  return apiRequest('/me/email', { method: 'POST', body, schema: otpChallengeSchema });
}

export function confirmEmailChange(body: OtpCheckInput) {
  return apiRequest('/me/email/verify', { method: 'POST', body });
}

export function useSaveAvatar() {
  const queryClient = useQueryClient();
  return useMutation({
    /** null removes the picture. */
    mutationFn: (picture: Blob | null) => {
      if (!picture) return apiRequest('/me/avatar', { method: 'DELETE' });
      const body = new FormData();
      body.append(AVATAR_FIELD, picture, 'avatar');
      return apiRequest('/me/avatar', { method: 'POST', body });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: PICTURES_KEY, exact: true });
      await queryClient.invalidateQueries({ queryKey: PROFILE_KEY });
    },
  });
}

/** Who in the company has a picture. */
export function usePictureVersions() {
  return useQuery({
    queryKey: PICTURES_KEY,
    queryFn: () => apiRequest('/avatars', { schema: avatarIndexSchema }),
  }).data?.versions;
}

/** As a data URL: the request needs the access token, and nothing has to be released afterwards. */
export async function loadPicture(personId: string): Promise<string> {
  const picture = await apiDownload(`/avatars/${personId}`);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(reader.result as string);
    };
    reader.onerror = () => {
      reject(new Error('The picture could not be read'));
    };
    reader.readAsDataURL(picture);
  });
}
