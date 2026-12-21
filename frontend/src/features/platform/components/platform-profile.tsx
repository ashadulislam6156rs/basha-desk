"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Clock, ShieldCheck } from "lucide-react";
import { ProfileView } from "@/components/common/profile/profile-view";
import { formatDate, formatDateTime } from "@/lib/format";
import {
  changePlatformPassword,
  getPlatformAvatarBlob,
  removePlatformAvatar,
  updatePlatformProfile,
  uploadPlatformAvatar,
} from "../api/platform-auth.api";
import { usePlatformAuth } from "../hooks/use-platform-auth";

const ME_KEY = ["platform", "auth", "me"] as const;

export function PlatformProfile() {
  const { user } = usePlatformAuth();
  const queryClient = useQueryClient();
  if (!user) return null;

  const roleLabel = user.roleNameBn ?? (user.role === "SUPER_ADMIN" ? "সুপার অ্যাডমিন" : user.role.replaceAll("_", " "));
  const refresh = () => queryClient.invalidateQueries({ queryKey: ME_KEY });

  return (
    <ProfileView
      scope="platform"
      name={user.name}
      email={user.email}
      roleLabel={roleLabel}
      subtitle="প্ল্যাটফর্ম অ্যাডমিন"
      avatarVersion={user.avatarVersion}
      overview={[
        { icon: ShieldCheck, label: "অ্যাক্সেস", value: user.isSuperAdmin ? "পূর্ণ অ্যাক্সেস" : "ভূমিকা-ভিত্তিক অনুমতি" },
        { icon: Clock, label: "সর্বশেষ লগইন", value: user.lastLoginAt ? formatDateTime(user.lastLoginAt) : "—" },
        { icon: CalendarDays, label: "অ্যাকাউন্ট খোলা হয়েছে", value: user.createdAt ? formatDate(user.createdAt) : "—" },
      ]}
      api={{
        loadAvatar: getPlatformAvatarBlob,
        uploadAvatar: async (file) => { await uploadPlatformAvatar(file); await refresh(); },
        removeAvatar: async () => { await removePlatformAvatar(); await refresh(); },
        saveName: async (name) => { queryClient.setQueryData(ME_KEY, await updatePlatformProfile({ name })); },
        changePassword: changePlatformPassword,
      }}
    />
  );
}
