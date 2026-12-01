import type { Request, Response } from "express";

/**
 * Property scope (05_Schema §12.4): Owner/Accountant সাধারণত সব property, Manager/Caretaker
 * শুধু assign করা property। RLS tenant সীমা দেখে; property সীমা এই স্তরে বাধ্যতামূলক।
 */
export type PropertyScope = { all: true } | { all: false; ids: readonly string[] };

/** লগইন করা staff + তার property scope; service স্তরে পাস করা হয়। */
export type TenantActor = {
  tenantId: string;
  /** tenant এর IANA timezone ("আজ" কোন তারিখ, billing/overdue এর জন্য) */
  timezone: string;
  userId: string;
  membershipId: string;
  roleCode: string;
  scope: PropertyScope;
  ip?: string;
  requestId: string;
};

/** requireTenantSession এর পরে ডাকুন। */
export function tenantActorOf(request: Request, response: Response): TenantActor {
  const auth = response.locals.tenantAuth;
  const membership = auth.membership;
  return {
    tenantId: response.locals.tenantContext.id,
    timezone: response.locals.tenantContext.timezone,
    userId: auth.user.id,
    membershipId: membership.id,
    roleCode: membership.role.code,
    scope: membership.scopeAll
      ? { all: true }
      : {
          all: false,
          ids: membership.membershipPropertyScopesByMembership.map(
            (s: { propertyId: string }) => s.propertyId,
          ),
        },
    ip: request.ip,
    requestId: String(request.id),
  };
}

/** Prisma where এ property id ফিল্টার; সব property হলে undefined (ফিল্টার নেই)। */
export function scopedPropertyIds(scope: PropertyScope): { in: string[] } | undefined {
  return scope.all ? undefined : { in: [...scope.ids] };
}

export function canAccessProperty(scope: PropertyScope, propertyId: string) {
  return scope.all || scope.ids.includes(propertyId);
}
