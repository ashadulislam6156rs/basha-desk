"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getProfile, login, logout, updateProfile } from "../api/auth.api";
import type { LoginRequest, ProfileUpdateInput } from "../types/auth.types";
import { queryKeys } from "@/lib/query/query-keys";

export function useAuth(options: { loadProfile?: boolean } = {}) {
  const queryClient = useQueryClient();
  const profileQuery = useQuery({
    queryKey: queryKeys.auth.profile(),
    queryFn: getProfile,
    enabled: options.loadProfile ?? true,
    retry: false,
  });

  const loginMutation = useMutation({
    mutationFn: (input: LoginRequest) => login(input),
    onSuccess: (profile) => queryClient.setQueryData(queryKeys.auth.profile(), profile),
  });

  const updateProfileMutation = useMutation({
    mutationFn: (input: ProfileUpdateInput) => updateProfile(input),
    onSuccess: (profile) => queryClient.setQueryData(queryKeys.auth.profile(), profile),
  });

  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: () => queryClient.clear(),
  });

  return {
    user: profileQuery.data?.user ?? null,
    tenant: profileQuery.data?.tenant ?? null,
    membership: profileQuery.data?.membership ?? null,
    permissions: profileQuery.data?.permissions ?? [],
    profile: profileQuery.data ?? null,
    isLoading: profileQuery.isLoading,
    isAuthenticated: Boolean(profileQuery.data),
    error: profileQuery.error,
    refetchProfile: profileQuery.refetch,
    login: loginMutation.mutateAsync,
    isLoggingIn: loginMutation.isPending,
    loginError: loginMutation.error,
    updateProfile: updateProfileMutation.mutateAsync,
    isUpdatingProfile: updateProfileMutation.isPending,
    logout: logoutMutation.mutateAsync,
    isLoggingOut: logoutMutation.isPending,
  };
}
