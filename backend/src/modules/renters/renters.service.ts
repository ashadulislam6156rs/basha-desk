// Renter service (Plan P2-04)। সব ফাংশন বাইরে থেকে পাওয়া tenant transaction এ চলে।
//
// Property scope: renter সরাসরি property তে নয়, agreement এর মাধ্যমে। সীমিত staff দেখে
//   (ক) তার property তে যার agreement আছে, এবং (খ) যার এখনো কোনো agreement নেই
//   (নইলে নতুন renter বানিয়ে নিজেই দেখতে/agreement করতে পারত না)।
// NID: শুধু এনক্রিপ্টেড (nid_enc) + শেষ ৪ সংখ্যা; পুরো NID শুধু /nid endpoint এ, audit সহ।
import { Prisma } from "@prisma/client";
import { AppError } from "../../common/app-error.js";
import { writeAudit } from "../../common/audit.js";
import { type ListQuery, paginationMeta } from "../../common/list-query.js";
import { canAccessProperty, type TenantActor } from "../../common/tenant-actor.js";
import { decryptNid, encryptNid } from "../../lib/nid-crypto.js";
import type { RenterCreateInput, RenterListFilter, RenterUpdateInput } from "./renters.validation.js";

type Tx = Prisma.TransactionClient;

const RUNNING: Prisma.AgreementWhereInput = { status: { in: ["ACTIVE", "ENDING"] } };
const UNPAID = ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] as const;

const renterSelect = {
  id: true,
  fullName: true,
  phone: true,
  email: true,
  nidLast4: true,
  addressPermanent: true,
  occupation: true,
  emergencyName: true,
  emergencyPhone: true,
  notes: true,
  creditBalance: true,
  userId: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.RenterSelect;

function scopeWhere(actor: TenantActor): Prisma.RenterWhereInput {
  if (actor.scope.all) return {};
  const ids = [...actor.scope.ids];
  return {
    OR: [{ agreementsByRenter: { some: { propertyId: { in: ids } } } }, { agreementsByRenter: { none: {} } }],
  };
}

/** Scope নিয়মে দেখা যায় এমন renter (Agreement ও এটা দিয়ে renter যাচাই করে); নইলে 404। */
export async function findScopedRenter(tx: Tx, actor: TenantActor, renterId: string) {
  const renter = await tx.renter.findFirst({
    where: { id: renterId, tenantId: actor.tenantId, deletedAt: null, ...scopeWhere(actor) },
    select: { ...renterSelect, nidEnc: true },
  });
  if (!renter) throw new AppError(404, "ERR_RENTER_NOT_FOUND", "Not Found", "Renter not found.");
  return renter;
}

/** ফোন আগে থেকে থাকলে 409 + বিদ্যমান renter এর id (UI লিংক দেখাবে)। */
async function assertPhoneFree(tx: Tx, tenantId: string, phone: string, exceptId?: string) {
  const existing = await tx.renter.findFirst({
    where: { tenantId, phone, deletedAt: null, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    select: { id: true, fullName: true },
  });
  if (existing) {
    throw new AppError(409, "ERR_RENTER_PHONE_EXISTS", "Conflict", `This number already belongs to ${existing.fullName}.`, {
      existingRenterId: existing.id,
    });
  }
}

const nidFields = (nid: string | null | undefined, tenantId: string) =>
  nid === undefined
    ? {}
    : nid === null
      ? { nidEnc: null, nidLast4: null }
      : { nidEnc: new Uint8Array(encryptNid(nid, tenantId)), nidLast4: nid.slice(-4) };

/** Audit এ PII কম: ফোন মাস্ক, NID শুধু "আছে/নেই"। */
const auditView = (r: { fullName: string; phone: string; email: string | null; nidLast4: string | null }) => ({
  fullName: r.fullName,
  phone: `${r.phone.slice(0, 6)}****${r.phone.slice(-3)}`,
  email: r.email,
  hasNid: r.nidLast4 !== null,
});

/** তালিকা/ডিটেইলের জন্য: চলমান space ও মোট বকেয়া। */
async function occupancyAndDues(tx: Tx, tenantId: string, renterIds: string[], scope: TenantActor["scope"]) {
  if (renterIds.length === 0) return { spaces: new Map(), dues: new Map() };
  const propertyFilter = scope.all ? {} : { propertyId: { in: [...scope.ids] } };
  const [agreements, invoices] = await Promise.all([
    tx.agreement.findMany({
      where: { tenantId, renterId: { in: renterIds }, ...RUNNING, ...propertyFilter },
      select: {
        renterId: true,
        agreementSpacesByAgreement: {
          select: { space: { select: { id: true, code: true, property: { select: { id: true, name: true } } } } },
        },
      },
    }),
    tx.invoice.groupBy({
      by: ["renterId"],
      where: { tenantId, renterId: { in: renterIds }, status: { in: [...UNPAID] }, ...propertyFilter },
      _sum: { total: true, paidAmount: true },
    }),
  ]);
  const spaces = new Map<string, { id: string; code: string; property: { id: string; name: string } }[]>();
  for (const a of agreements) {
    const list = spaces.get(a.renterId) ?? [];
    list.push(...a.agreementSpacesByAgreement.map((s) => s.space));
    spaces.set(a.renterId, list);
  }
  const dues = new Map<string, string>();
  for (const i of invoices) {
    dues.set(i.renterId, (i._sum.total ?? new Prisma.Decimal(0)).minus(i._sum.paidAmount ?? 0).toFixed(2));
  }
  return { spaces, dues };
}

export async function listRenters(tx: Tx, actor: TenantActor, query: ListQuery, filter: RenterListFilter) {
  if (filter.propertyId && !canAccessProperty(actor.scope, filter.propertyId)) {
    return { data: [], meta: paginationMeta(query.page, query.pageSize, 0) };
  }
  const digits = query.search?.replace(/\D/g, "");
  const and: Prisma.RenterWhereInput[] = [scopeWhere(actor)];
  if (filter.occupancy === "active") and.push({ agreementsByRenter: { some: RUNNING } });
  if (filter.occupancy === "none") and.push({ agreementsByRenter: { none: RUNNING } });
  if (filter.propertyId) and.push({ agreementsByRenter: { some: { propertyId: filter.propertyId } } });
  if (query.search) {
    and.push({
      OR: [
        { fullName: { contains: query.search, mode: "insensitive" } },
        { email: { contains: query.search, mode: "insensitive" } },
        ...(digits && digits.length >= 3 ? [{ phone: { contains: digits.replace(/^0/, "") } }] : []),
      ],
    });
  }
  const where: Prisma.RenterWhereInput = { tenantId: actor.tenantId, deletedAt: null, AND: and };
  const orderBy = [{ [query.sort]: query.order }, { id: "asc" }] as Prisma.RenterOrderByWithRelationInput[];
  const [items, total] = await Promise.all([
    tx.renter.findMany({ where, select: renterSelect, orderBy, skip: query.skip, take: query.take }),
    tx.renter.count({ where }),
  ]);
  const { spaces, dues } = await occupancyAndDues(tx, actor.tenantId, items.map((r) => r.id), actor.scope);
  return {
    data: items.map((r) => ({ ...r, activeSpaces: spaces.get(r.id) ?? [], outstanding: dues.get(r.id) ?? "0.00" })),
    meta: paginationMeta(query.page, query.pageSize, total),
  };
}

export async function getRenter(tx: Tx, actor: TenantActor, renterId: string) {
  const { nidEnc: _nid, ...renter } = await findScopedRenter(tx, actor, renterId);
  const [agreements, extra] = await Promise.all([
    tx.agreement.findMany({
      where: { tenantId: actor.tenantId, renterId, ...(actor.scope.all ? {} : { propertyId: { in: [...actor.scope.ids] } }) },
      orderBy: { startDate: "desc" },
      select: {
        id: true,
        number: true,
        status: true,
        startDate: true,
        endDate: true,
        property: { select: { id: true, name: true } },
        agreementSpacesByAgreement: { select: { space: { select: { id: true, code: true } } } },
      },
    }),
    occupancyAndDues(tx, actor.tenantId, [renterId], actor.scope),
  ]);
  return {
    ...renter,
    agreements: agreements.map(({ agreementSpacesByAgreement, ...a }) => ({ ...a, spaces: agreementSpacesByAgreement.map((s) => s.space) })),
    activeSpaces: extra.spaces.get(renterId) ?? [],
    outstanding: extra.dues.get(renterId) ?? "0.00",
  };
}

export async function createRenter(tx: Tx, actor: TenantActor, input: RenterCreateInput) {
  await assertPhoneFree(tx, actor.tenantId, input.phone);
  const renter = await tx.renter.create({
    data: {
      tenantId: actor.tenantId,
      fullName: input.fullName,
      phone: input.phone,
      email: input.email ?? null,
      addressPermanent: input.addressPermanent ?? null,
      occupation: input.occupation ?? null,
      emergencyName: input.emergencyName ?? null,
      emergencyPhone: input.emergencyPhone ?? null,
      notes: input.notes ?? null,
      ...nidFields(input.nid, actor.tenantId),
    },
    select: renterSelect,
  });
  await writeAudit(tx, actor, "renter.create", "renter", renter.id, { after: auditView(renter) });
  return { ...renter, agreements: [], activeSpaces: [], outstanding: "0.00" };
}

export async function updateRenter(tx: Tx, actor: TenantActor, renterId: string, input: RenterUpdateInput) {
  const before = await findScopedRenter(tx, actor, renterId);
  if (input.phone && input.phone !== before.phone) await assertPhoneFree(tx, actor.tenantId, input.phone, renterId);

  const data: Prisma.RenterUncheckedUpdateInput = { ...nidFields(input.nid, actor.tenantId) };
  for (const key of ["fullName", "phone", "email", "addressPermanent", "occupation", "emergencyName", "emergencyPhone", "notes"] as const) {
    if (input[key] !== undefined) (data as Record<string, unknown>)[key] = input[key];
  }
  const after = await tx.renter.update({ where: { id: renterId }, data, select: renterSelect });
  await writeAudit(tx, actor, "renter.update", "renter", renterId, {
    before: auditView(before),
    after: { ...auditView(after), changed: Object.keys(data).filter((k) => k !== "nidEnc") },
  });
  return after;
}

/** পুরো NID দেখা: আলাদা permission + প্রতিবার audit। */
export async function revealRenterNid(tx: Tx, actor: TenantActor, renterId: string) {
  const renter = await findScopedRenter(tx, actor, renterId);
  if (!renter.nidEnc) throw new AppError(404, "ERR_RENTER_NO_NID", "Not Found", "No NID is stored for this renter.");
  const nid = decryptNid(renter.nidEnc, actor.tenantId);
  await writeAudit(tx, actor, "renter.nid.reveal", "renter", renterId, { after: { nidLast4: renter.nidLast4 } });
  return { nid };
}

/**
 * Soft delete — শুধু যার কোনো agreement হয়নি (ইতিহাস থাকলে মোছা যায় না)।
 * NID মুছে ফেলা হয় (ডাটা কম রাখা), ফোন ছেড়ে দেওয়া হয় যাতে আবার ব্যবহার করা যায়।
 */
export async function deleteRenter(tx: Tx, actor: TenantActor, renterId: string) {
  const renter = await findScopedRenter(tx, actor, renterId);
  const [agreements, invoices, payments] = await Promise.all([
    tx.agreement.count({ where: { tenantId: actor.tenantId, renterId } }),
    tx.invoice.count({ where: { tenantId: actor.tenantId, renterId } }),
    tx.payment.count({ where: { tenantId: actor.tenantId, renterId } }),
  ]);
  if (agreements + invoices + payments > 0) {
    throw new AppError(409, "ERR_RENTER_HAS_HISTORY", "Conflict", "This renter has agreements or payments and cannot be deleted.");
  }
  await tx.renter.update({
    where: { id: renterId },
    data: { deletedAt: new Date(), phone: `${renter.phone}~deleted-${renterId.slice(-8)}`, nidEnc: null, nidLast4: null },
  });
  await writeAudit(tx, actor, "renter.delete", "renter", renterId, { before: auditView(renter) });
}
