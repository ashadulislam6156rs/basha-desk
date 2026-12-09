"use client";

import { Building2, Clock, Globe, KeyRound, Layers } from "lucide-react";
import { ProfileView } from "@/components/common/profile/profile-view";
import { changePassword, getAvatarBlob, removeAvatar, uploadAvatar } from "@/features/auth/api/auth.api";
import { useT } from "@/lib/ui-language";
import { formatNumber } from "@/lib/format";
import { useWorkspace } from "../use-workspace";

export function ProfilePage() {
  const { language } = useT();
  const { user, tenant, membership, permissions, updateProfile, refetchProfile, locale } = useWorkspace();
  if (!user || !tenant || !membership) return null;

  const roleLabel = (language === "en" ? membership.role.nameEn : membership.role.nameBn) || membership.role.nameEn;
  const propertyCount = membership.propertyIds.length;

  return (
    <ProfileView
      scope="tenant"
      name={user.name}
      email={user.email}
      phone={user.phone}
      roleLabel={roleLabel}
      subtitle={tenant.name}
      avatarVersion={user.avatarVersion}
      overview={[
        { icon: Building2, label: "ওয়ার্কস্পেস", value: tenant.name },
        { icon: Globe, label: "সাইট", value: tenant.resolvedHost },
        { icon: Layers, label: "প্রপার্টির পরিধি", value: membership.scopeAll ? "সব প্রপার্টি" : `${formatNumber(propertyCount, locale)}টি প্রপার্টি` },
        { icon: KeyRound, label: "অনুমতি", value: `${formatNumber(permissions.length, locale)}টি` },
        { icon: Clock, label: "সময় অঞ্চল", value: tenant.timezone },
      ]}
      api={{
        loadAvatar: getAvatarBlob,
        uploadAvatar: async (file) => { await uploadAvatar(file); await refetchProfile(); },
        removeAvatar: async () => { await removeAvatar(); await refetchProfile(); },
        saveName: (name) => updateProfile({ name }),
        changePassword,
      }}
    />
  );
}
