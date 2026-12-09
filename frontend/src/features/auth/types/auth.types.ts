export type TenantProfile = {
  user: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    locale: string;
    theme: "light" | "dark" | "system";
    /** প্রোফাইল ছবি থাকলে তার সংস্করণ (cache-bust); না থাকলে null */
    avatarVersion: string | null;
  };
  tenant: {
    id: string;
    slug: string;
    name: string;
    timezone: string;
    currency: string;
    defaultLocale: string;
    resolvedHost: string;
  };
  membership: {
    id: string;
    role: { id: string; code: string; nameBn: string; nameEn: string };
    scopeAll: boolean;
    propertyIds: string[];
  };
  permissions: string[];
  session?: { expiresAt: string; absoluteExpiresAt: string };
};

export type LoginInput = {
  identifier: string;
  password: string;
};

export type LoginRequest = LoginInput & {
  /** Development-only helper. Production resolves the tenant from its host. */
  tenantSlug?: string;
};

export type ProfileUpdateInput = {
  name?: string;
  locale?: "bn" | "en";
  theme?: "light" | "dark" | "system";
};
