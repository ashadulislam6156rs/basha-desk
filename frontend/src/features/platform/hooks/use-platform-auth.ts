"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { confirmPlatformMfa, getPlatformMe, platformLogin, platformLogout, setupPlatformMfa } from "../api/platform-auth.api";

const platformQueryKey = ["platform", "auth", "me"] as const;

export function usePlatformAuth(options: { loadProfile?: boolean } = {}) {
  const queryClient = useQueryClient();
  const profileQuery = useQuery({ queryKey: platformQueryKey, queryFn: getPlatformMe, retry: false, enabled: options.loadProfile ?? true });
  const saveUser = (user: Awaited<ReturnType<typeof getPlatformMe>>) => queryClient.setQueryData(platformQueryKey, user);

  const loginMutation = useMutation({ mutationFn: platformLogin, onSuccess: saveUser });
  const mfaSetupMutation = useMutation({ mutationFn: setupPlatformMfa });
  const mfaConfirmMutation = useMutation({ mutationFn: confirmPlatformMfa, onSuccess: saveUser });
  const logoutMutation = useMutation({ mutationFn: platformLogout, onSuccess: () => queryClient.removeQueries({ queryKey: ["platform"] }) });

  return {
    user: profileQuery.data ?? null,
    isLoading: profileQuery.isLoading,
    error: profileQuery.error,
    login: loginMutation.mutateAsync,
    isLoggingIn: loginMutation.isPending,
    setupMfa: mfaSetupMutation.mutateAsync,
    isSettingUpMfa: mfaSetupMutation.isPending,
    confirmMfa: mfaConfirmMutation.mutateAsync,
    isConfirmingMfa: mfaConfirmMutation.isPending,
    logout: logoutMutation.mutateAsync,
  };
}
