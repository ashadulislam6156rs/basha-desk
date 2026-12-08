// Agreement service (Plan P2-07, P2-08)। সব ফাংশন বাইরে থেকে পাওয়া tenant transaction এ চলে।
//
// Concurrency: প্রতিটি অবস্থা-বদল `where { id, version, status }` দিয়ে লেখে, তাই একই চুক্তিতে
// দুটো সমান্তরাল কাজের একটা 409 পায়। Space দখল `where status IN (VACANT, RESERVED)` দিয়ে,
// আর DB তে EXCLUDE constraint (agreement_spaces_no_overlap_active) একই space এ দুটো সক্রিয়
// চুক্তির তারিখ মেলা আটকায় — আলাদা চুক্তি একসাথে activate হলেও।
import { Prisma } from "@prisma/client";
import { AppError } from "../../common/app-error.js";
import { writeAudit } from "../../common/audit.js";
import { type ListQuery, paginationMeta } from "../../common/list-query.js";
import { canAccessProperty, scopedPropertyIds, type TenantActor } from "../../common/tenant-actor.js";
import { postDepositJournal } from "../ledger/ledger.service.js";
import { findScopedRenter } from "../renters/renters.service.js";
import { dateOnly, formatAgreementNumber, nextAgreementStatus, type AgreementAction, type AgreementStatus } from "./agreement-status.js";
import type {
  AgreementActivateInput,
  AgreementCreateInput,
  AgreementListFilter,
  AgreementUpdateInput,
  ChargeLineInput,
} from "./agreements.validation.js";

type Tx = Prisma.TransactionClient;

const UNPAID = ["ISSUED", "PARTIALLY_PAID", "OVERDUE"] as const;

const detailSelect = {
  id: true,
  number: true,
  status: true,
  propertyId: true,
  renterId: true,
  startDate: true,
  endDate: true,
  billingDay: true,
  dueDays: true,
  securityDeposit: true,
  notes: true,
  activatedAt: true,
  endedAt: true,
  cancelledAt: true,
  cancelReason: true,
  version: true,
  createdAt: true,
  updatedAt: true,
  property: { select: { id: true, name: true } },
  renter: { select: { id: true, fullName: true, phone: true } },
  agreementSpacesByAgreement: {
    orderBy: { fromDate: "asc" },
    select: {
      id: true,
      rentAmount: true,
      fromDate: true,
      toDate: true,
      isActive: true,
      space: { select: { id: true, code: true, type: true, status: true } },
    },
  },
  agreementChargesByAgreement: {
    orderBy: { startDate: "asc" },
    select: {
      id: true,
      amount: true,
      frequency: true,
      description: true,
      startDate: true,
      endDate: true,
      isActive: true,
      chargeType: { select: { id: true, code: true, nameBn: true, nameEn: true, category: true } },
    },
  },
  deposit: { select: { id: true, balance: true } },
} satisfies Prisma.AgreementSelect;

type AgreementRow = Prisma.AgreementGetPayload<{ select: typeof detailSelect }>;

function present(a: AgreementRow) {
  const { agreementSpacesByAgreement, agreementChargesByAgreement, ...rest } = a;
  const activeSpaces = agreementSpacesByAgreement.filter((s) => s.isActive);
  const currentSpaces = a.status === "DRAFT" ? agreementSpacesByAgreement : activeSpaces.length ? activeSpaces : agreementSpacesByAgreement.slice(-1);
  const monthlyRent = currentSpaces.reduce((sum, s) => sum.plus(s.rentAmount), new Prisma.Decimal(0));
  return { ...rest, spaces: agreementSpacesByAgreement, charges: agreementChargesByAgreement, monthlyRent: monthlyRent.toFixed(2) };
}

/** Scope এর বাইরে বা না থাকলে 404। */
async function findScopedAgreement(tx: Tx, actor: TenantActor, agreementId: string) {
  const a = await tx.agreement.findFirst({ where: { id: agreementId, tenantId: actor.tenantId }, select: detailSelect });
  if (!a || !canAccessProperty(actor.scope, a.propertyId)) {
    throw new AppError(404, "ERR_AGREEMENT_NOT_FOUND", "Not Found", "Agreement not found.");
  }
  return a;
}

const versionConflict = () =>
  new AppError(409, "ERR_AGREEMENT_VERSION_CONFLICT", "Conflict", "Someone else changed this agreement. Reload and try again.");

/** অবস্থা-বদল: version ও বর্তমান status মিললে তবেই লেখে। */
async function transition(
  tx: Tx,
  a: AgreementRow,
  action: AgreementAction,
  version: number,
  data: Prisma.AgreementUncheckedUpdateManyInput = {},
) {
  const to = nextAgreementStatus(a.status as AgreementStatus, action);
  const written = await tx.agreement.updateMany({
    where: { id: a.id, version, status: a.status },
    data: { ...data, status: to, version: { increment: 1 } },
  });
  if (written.count !== 1) throw versionConflict();
  return to;
}

async function nextNumber(tx: Tx, tenantId: string, year: number) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`agreement_number:${tenantId}`}, 0))`;
  const prefix = `AG-${year}-`;
  const last = await tx.agreement.findFirst({
    where: { tenantId, number: { startsWith: prefix } },
    orderBy: { number: "desc" },
    select: { number: true },
  });
  return formatAgreementNumber(year, last ? Number(last.number.slice(prefix.length)) + 1 : 1);
}

/** সব space একই (scope এর ভেতরের, সক্রিয়) property র; rent না দিলে space এর defaultRent। */
async function resolveSpaces(tx: Tx, actor: TenantActor, lines: { spaceId: string; rentAmount?: number }[]) {
  const ids = lines.map((l) => l.spaceId);
  const spaces = await tx.space.findMany({
    where: { id: { in: ids }, tenantId: actor.tenantId, deletedAt: null },
    select: { id: true, code: true, propertyId: true, isArchived: true, defaultRent: true, property: { select: { isArchived: true, deletedAt: true } } },
  });
  const byId = new Map(spaces.map((s) => [s.id, s]));
  const missing = ids.filter((id) => !byId.has(id) || !canAccessProperty(actor.scope, byId.get(id)!.propertyId));
  if (missing.length) throw new AppError(422, "ERR_SPACE_INVALID", "Validation Error", "One or more spaces were not found.");
  const propertyIds = new Set(spaces.map((s) => s.propertyId));
  if (propertyIds.size !== 1) {
    throw new AppError(422, "ERR_SPACES_MIXED_PROPERTIES", "Validation Error", "All spaces in one agreement must belong to the same property.");
  }
  const unusable = spaces.filter((s) => s.isArchived || s.property.isArchived || s.property.deletedAt);
  if (unusable.length) {
    throw new AppError(422, "ERR_SPACE_ARCHIVED", "Validation Error", `Archived space(s): ${unusable.map((s) => s.code).join(", ")}.`);
  }
  return {
    propertyId: spaces[0].propertyId,
    lines: lines.map((l) => ({ spaceId: l.spaceId, rentAmount: l.rentAmount ?? byId.get(l.spaceId)!.defaultRent })),
  };
}

async function assertChargeTypes(tx: Tx, tenantId: string, charges: { chargeTypeId: string }[]) {
  const ids = [...new Set(charges.map((c) => c.chargeTypeId))];
  if (!ids.length) return;
  const found = await tx.chargeType.count({ where: { id: { in: ids }, tenantId, isActive: true } });
  if (found !== ids.length) throw new AppError(422, "ERR_CHARGE_TYPE_INVALID", "Validation Error", "One or more charge types are invalid or inactive.");
}

const chargeRows = (tenantId: string, agreementId: string, startDate: Date, charges: ChargeLineInput[]) =>
  charges.map((c) => ({
    tenantId,
    agreementId,
    chargeTypeId: c.chargeTypeId,
    amount: c.amount,
    frequency: c.frequency,
    description: c.description ?? null,
    startDate: c.startDate ?? startDate,
    endDate: c.endDate ?? null,
  }));

const summary = (a: { number: string; status: string; startDate: Date; endDate: Date | null }) => ({
  number: a.number,
  status: a.status,
  startDate: a.startDate.toISOString().slice(0, 10),
  endDate: a.endDate?.toISOString().slice(0, 10) ?? null,
});

// ------------------------------------------------------------------ read

export async function listAgreements(tx: Tx, actor: TenantActor, query: ListQuery, filter: AgreementListFilter) {
  if (filter.propertyId && !canAccessProperty(actor.scope, filter.propertyId)) {
    return { data: [], meta: paginationMeta(query.page, query.pageSize, 0) };
  }
  const scoped = scopedPropertyIds(actor.scope);
  const where: Prisma.AgreementWhereInput = {
    tenantId: actor.tenantId,
    ...(filter.propertyId ? { propertyId: filter.propertyId } : scoped ? { propertyId: scoped } : {}),
    ...(filter.status === "running" ? { status: { in: ["ACTIVE", "ENDING"] } } : filter.status ? { status: filter.status } : {}),
    ...(filter.renterId ? { renterId: filter.renterId } : {}),
    ...(filter.spaceId ? { agreementSpacesByAgreement: { some: { spaceId: filter.spaceId } } } : {}),
    ...(query.search
      ? {
          OR: [
            { number: { contains: query.search, mode: "insensitive" } },
            { renter: { fullName: { contains: query.search, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
  const orderBy = [{ [query.sort]: query.order }, { id: "asc" }] as Prisma.AgreementOrderByWithRelationInput[];
  const [items, total] = await Promise.all([
    tx.agreement.findMany({ where, select: detailSelect, orderBy, skip: query.skip, take: query.take }),
    tx.agreement.count({ where }),
  ]);
  return { data: items.map(present), meta: paginationMeta(query.page, query.pageSize, total) };
}

export async function getAgreement(tx: Tx, actor: TenantActor, agreementId: string) {
  return present(await findScopedAgreement(tx, actor, agreementId));
}

// ------------------------------------------------------------------ draft

export async function createAgreement(tx: Tx, actor: TenantActor, input: AgreementCreateInput) {
  await findScopedRenter(tx, actor, input.renterId);
  const { propertyId, lines } = await resolveSpaces(tx, actor, input.spaces);
  await assertChargeTypes(tx, actor.tenantId, input.charges);

  const agreement = await tx.agreement.create({
    data: {
      tenantId: actor.tenantId,
      propertyId,
      renterId: input.renterId,
      number: await nextNumber(tx, actor.tenantId, input.startDate.getUTCFullYear()),
      startDate: input.startDate,
      endDate: input.endDate ?? null,
      billingDay: input.billingDay,
      dueDays: input.dueDays,
      securityDeposit: input.securityDeposit,
      notes: input.notes ?? null,
      createdById: actor.userId,
    },
    select: { id: true, number: true, status: true, startDate: true, endDate: true },
  });
  await tx.agreementSpace.createMany({
    data: lines.map((l) => ({
      tenantId: actor.tenantId,
      agreementId: agreement.id,
      spaceId: l.spaceId,
      rentAmount: l.rentAmount,
      fromDate: input.startDate,
      toDate: input.endDate ?? null,
    })),
  });
  if (input.charges.length) {
    await tx.agreementCharge.createMany({ data: chargeRows(actor.tenantId, agreement.id, input.startDate, input.charges) });
  }
  await writeAudit(tx, actor, "agreement.create", "agreement", agreement.id, {
    after: { ...summary(agreement), renterId: input.renterId, spaceIds: lines.map((l) => l.spaceId) },
  });
  return getAgreement(tx, actor, agreement.id);
}

/** শুধু DRAFT। চালু হওয়ার পর ভাড়া বদলাতে নতুন চুক্তি/সংশোধন লাগবে (AppFlow §4.6)। */
export async function updateAgreement(tx: Tx, actor: TenantActor, agreementId: string, input: AgreementUpdateInput) {
  const before = await findScopedAgreement(tx, actor, agreementId);
  if (before.status !== "DRAFT") {
    if ((before.status !== "ACTIVE" && before.status !== "ENDING") || !input.effectiveDate || !input.spaces || !input.charges) {
      throw new AppError(409, "ERR_AGREEMENT_NOT_DRAFT", "Conflict", "Active agreement changes require spaces, charges, and an effective date.");
    }
    if (input.version !== before.version) throw versionConflict();
    const effectiveDate = input.effectiveDate;
    const today = dateOnly(new Date());
    if (effectiveDate <= today || (before.endDate && effectiveDate > before.endDate)) {
      throw new AppError(422, "ERR_EFFECTIVE_DATE_INVALID", "Validation Error", "The effective date must be in the future and within the agreement term.");
    }
    const currentSpaces = before.agreementSpacesByAgreement.filter((line) => line.isActive && (!line.toDate || line.toDate >= effectiveDate));
    const requestedIds = input.spaces.map((line) => line.spaceId).sort();
    const currentIds = currentSpaces.map((line) => line.space.id).sort();
    if (requestedIds.length !== currentIds.length || requestedIds.some((id, index) => id !== currentIds[index])) {
      throw new AppError(422, "ERR_ACTIVE_SPACE_CHANGE", "Validation Error", "Active agreement edits can change rent for current spaces, but cannot add or remove spaces.");
    }
    await assertChargeTypes(tx, actor.tenantId, input.charges);
    const written = await tx.agreement.updateMany({ where: { id: agreementId, version: input.version, status: before.status }, data: { version: { increment: 1 } } });
    if (written.count !== 1) throw versionConflict();
    const dayBefore = new Date(effectiveDate.getTime() - 86_400_000);
    for (const line of currentSpaces) {
      await tx.agreementSpace.update({ where: { id: line.id }, data: { toDate: dayBefore, isActive: false } });
    }
    await tx.agreementSpace.createMany({ data: input.spaces.map((line) => ({ tenantId: actor.tenantId, agreementId, spaceId: line.spaceId, rentAmount: line.rentAmount ?? currentSpaces.find((s) => s.space.id === line.spaceId)!.rentAmount, fromDate: effectiveDate, toDate: before.endDate, isActive: true })) });
    const currentCharges = before.agreementChargesByAgreement.filter((line) => line.isActive && (!line.endDate || line.endDate >= effectiveDate));
    for (const line of currentCharges) await tx.agreementCharge.update({ where: { id: line.id }, data: { endDate: dayBefore, isActive: false } });
    const amendedCharges = chargeRows(actor.tenantId, agreementId, effectiveDate, input.charges).map((line) => ({ ...line, startDate: effectiveDate }));
    if (amendedCharges.length) await tx.agreementCharge.createMany({ data: amendedCharges });
    const after = await findScopedAgreement(tx, actor, agreementId);
    await writeAudit(tx, actor, "agreement.update", "agreement", agreementId, { before: summary(before), after: { ...summary(after), effectiveDate: effectiveDate.toISOString().slice(0, 10) } });
    return present(after);
  }
  if (input.renterId) await findScopedRenter(tx, actor, input.renterId);
  const resolved = input.spaces ? await resolveSpaces(tx, actor, input.spaces) : null;
  if (input.charges) await assertChargeTypes(tx, actor.tenantId, input.charges);

  const startDate = input.startDate ?? before.startDate;
  const endDate = input.endDate !== undefined ? input.endDate : before.endDate;
  if (endDate && endDate < startDate) throw new AppError(422, "ERR_VALIDATION", "Validation Error", "endDate must be on or after startDate.");

  const data: Prisma.AgreementUncheckedUpdateManyInput = { version: { increment: 1 }, startDate, endDate };
  if (resolved) data.propertyId = resolved.propertyId;
  for (const key of ["renterId", "billingDay", "dueDays", "securityDeposit", "notes"] as const) {
    if (input[key] !== undefined) (data as Record<string, unknown>)[key] = input[key];
  }
  const written = await tx.agreement.updateMany({ where: { id: agreementId, version: input.version, status: "DRAFT" }, data });
  if (written.count !== 1) throw versionConflict();

  if (resolved) {
    await tx.agreementSpace.deleteMany({ where: { tenantId: actor.tenantId, agreementId } });
    await tx.agreementSpace.createMany({
      data: resolved.lines.map((l) => ({ tenantId: actor.tenantId, agreementId, spaceId: l.spaceId, rentAmount: l.rentAmount, fromDate: startDate, toDate: endDate })),
    });
  } else {
    await tx.agreementSpace.updateMany({ where: { tenantId: actor.tenantId, agreementId }, data: { fromDate: startDate, toDate: endDate } });
  }
  if (input.charges) {
    await tx.agreementCharge.deleteMany({ where: { tenantId: actor.tenantId, agreementId } });
    if (input.charges.length) await tx.agreementCharge.createMany({ data: chargeRows(actor.tenantId, agreementId, startDate, input.charges) });
  }

  const after = await findScopedAgreement(tx, actor, agreementId);
  await writeAudit(tx, actor, "agreement.update", "agreement", agreementId, { before: summary(before), after: summary(after) });
  return present(after);
}

/** DRAFT মুছে ফেলা (চালু হয়নি, তাই কোনো ইতিহাস নেই)। */
export async function deleteDraftAgreement(tx: Tx, actor: TenantActor, agreementId: string) {
  const a = await findScopedAgreement(tx, actor, agreementId);
  if (a.status !== "DRAFT") throw new AppError(409, "ERR_AGREEMENT_NOT_DRAFT", "Conflict", "Only drafts can be deleted. Cancel or end it instead.");
  await tx.agreementCharge.deleteMany({ where: { tenantId: actor.tenantId, agreementId } });
  await tx.agreementSpace.deleteMany({ where: { tenantId: actor.tenantId, agreementId } });
  await tx.agreement.delete({ where: { id: agreementId } });
  await writeAudit(tx, actor, "agreement.delete", "agreement", agreementId, { before: summary(a) });
}

// ------------------------------------------------------------------ lifecycle

/**
 * DRAFT → ACTIVE: space গুলো এখনো খালি (VACANT/RESERVED) হলে OCCUPIED, agreement_spaces সক্রিয়,
 * deposit রেকর্ড তৈরি (হাতে পেলে প্রথম RECEIVED লেনদেন সহ)।
 */
export async function activateAgreement(tx: Tx, actor: TenantActor, agreementId: string, input: AgreementActivateInput, allowReserved = true) {
  const a = await findScopedAgreement(tx, actor, agreementId);
  nextAgreementStatus(a.status as AgreementStatus, "activate");
  const property = await tx.property.findFirstOrThrow({ where: { id: a.propertyId }, select: { isArchived: true } });
  if (property.isArchived) throw new AppError(409, "ERR_PROPERTY_ARCHIVED", "Conflict", "Restore the property before activating agreements on it.");
  await findScopedRenter(tx, actor, a.renterId);

  if (input.depositReceived && Number(input.depositReceived.amount) > Number(a.securityDeposit)) {
    throw new AppError(422, "ERR_DEPOSIT_EXCEEDS_AGREED", "Validation Error", `The agreed deposit is ${a.securityDeposit.toFixed(2)}.`);
  }

  if (a.version !== input.version) throw versionConflict();

  // প্রতিটি space আলাদা করে দখল: অন্য কেউ আগে নিলে এই চুক্তি 409 (আর চুক্তি DRAFT ই থাকে)
  for (const line of a.agreementSpacesByAgreement) {
    const taken = await tx.space.updateMany({
      where: { id: line.space.id, status: allowReserved ? { in: ["VACANT", "RESERVED"] } : "VACANT", isArchived: false, deletedAt: null },
      data: { status: "OCCUPIED", version: { increment: 1 } },
    });
    if (taken.count !== 1) {
      throw new AppError(409, "ERR_SPACE_UNAVAILABLE", "Conflict", `Space ${line.space.code} is no longer available (${line.space.status}).`, {
        spaceId: line.space.id,
      });
    }
    await writeAudit(tx, actor, "space.occupy", "space", line.space.id, {
      before: { status: line.space.status },
      after: { status: "OCCUPIED", agreementId },
    });
  }
  await tx.agreementSpace.updateMany({ where: { tenantId: actor.tenantId, agreementId }, data: { isActive: true } });
  // version/status আবার যাচাই করে লেখে: একই চুক্তি দুবার সমান্তরালে activate হলে একটা 409
  await transition(tx, a, "activate", input.version, { activatedAt: new Date() });

  const deposit = await tx.deposit.create({ data: { tenantId: actor.tenantId, agreementId, renterId: a.renterId } });
  if (input.depositReceived) {
    await addDepositTxn(tx, actor, deposit.id, {
      type: "RECEIVED",
      amount: input.depositReceived.amount,
      method: input.depositReceived.method,
      reference: input.depositReceived.reference,
    });
  }
  await writeAudit(tx, actor, "agreement.activate", "agreement", agreementId, {
    before: { status: "DRAFT" },
    after: { status: "ACTIVE", depositReceived: input.depositReceived?.amount ?? 0 },
  });
  return getAgreement(tx, actor, agreementId);
}

/** ACTIVE → ENDING: চুক্তি শেষের নোটিশ, পরিকল্পিত শেষ তারিখ সহ। */
export async function giveNotice(tx: Tx, actor: TenantActor, agreementId: string, input: { version: number; plannedEndDate: Date; note?: string }) {
  const a = await findScopedAgreement(tx, actor, agreementId);
  if (input.plannedEndDate < a.startDate) throw new AppError(422, "ERR_VALIDATION", "Validation Error", "The end date is before the start date.");
  await transition(tx, a, "give_notice", input.version, { endDate: input.plannedEndDate });
  await tx.agreementSpace.updateMany({ where: { tenantId: actor.tenantId, agreementId }, data: { toDate: input.plannedEndDate } });
  await writeAudit(tx, actor, "agreement.notice", "agreement", agreementId, {
    before: summary(a),
    after: { status: "ENDING", endDate: input.plannedEndDate.toISOString().slice(0, 10), ...(input.note ? { note: input.note } : {}) },
  });
  return getAgreement(tx, actor, agreementId);
}

/** ENDING → ACTIVE: নোটিশ প্রত্যাহার; শেষ তারিখ আবার খোলা (বা নতুন দেওয়া)। */
export async function withdrawNotice(tx: Tx, actor: TenantActor, agreementId: string, input: { version: number; endDate?: Date | null }) {
  const a = await findScopedAgreement(tx, actor, agreementId);
  const endDate = input.endDate ?? null;
  if (endDate && endDate < a.startDate) throw new AppError(422, "ERR_VALIDATION", "Validation Error", "The end date is before the start date.");
  await transition(tx, a, "withdraw_notice", input.version, { endDate });
  await tx.agreementSpace.updateMany({ where: { tenantId: actor.tenantId, agreementId }, data: { toDate: endDate } });
  await writeAudit(tx, actor, "agreement.notice_withdrawn", "agreement", agreementId, { before: summary(a), after: { status: "ACTIVE", endDate: endDate?.toISOString().slice(0, 10) ?? null } });
  return getAgreement(tx, actor, agreementId);
}

/** নিজের দখলে থাকা space গুলো খালি করা (অন্য চুক্তির দখলে গেলে ছুঁয়ো না)। */
async function releaseSpaces(tx: Tx, actor: TenantActor, a: AgreementRow, reason: string) {
  for (const line of a.agreementSpacesByAgreement) {
    if (!line.isActive) continue;
    const freed = await tx.space.updateMany({
      where: { id: line.space.id, status: "OCCUPIED" },
      data: { status: "VACANT", version: { increment: 1 } },
    });
    if (freed.count === 1) {
      await writeAudit(tx, actor, "space.vacate", "space", line.space.id, { before: { status: "OCCUPIED" }, after: { status: "VACANT", agreementId: a.id, reason } });
    }
  }
}

async function outstandingFor(tx: Tx, tenantId: string, agreementId: string) {
  const sums = await tx.invoice.aggregate({
    where: { tenantId, agreementId, status: { in: [...UNPAID] } },
    _sum: { total: true, paidAmount: true },
  });
  return (sums._sum.total ?? new Prisma.Decimal(0)).minus(sums._sum.paidAmount ?? 0).toFixed(2);
}

/**
 * ACTIVE/ENDING → ENDED (move-out): space খালি, চার্জ বন্ধ। Deposit ফেরত/বাজেয়াপ্ত আলাদা
 * deposit লেনদেনে; ফলাফলে বকেয়া ও deposit ব্যালান্স থাকে যাতে UI নিষ্পত্তির স্ক্রিন দেখাতে পারে।
 */
export async function endAgreement(tx: Tx, actor: TenantActor, agreementId: string, input: { version: number; moveOutDate: Date; note?: string }) {
  const a = await findScopedAgreement(tx, actor, agreementId);
  if (input.moveOutDate < a.startDate) throw new AppError(422, "ERR_VALIDATION", "Validation Error", "The move-out date is before the start date.");
  await transition(tx, a, "end", input.version, { endDate: input.moveOutDate, endedAt: new Date() });
  await tx.agreementSpace.updateMany({ where: { tenantId: actor.tenantId, agreementId }, data: { toDate: input.moveOutDate, isActive: false } });
  await tx.agreementCharge.updateMany({
    where: { tenantId: actor.tenantId, agreementId, OR: [{ endDate: null }, { endDate: { gt: input.moveOutDate } }] },
    data: { endDate: input.moveOutDate },
  });
  await tx.agreementCharge.updateMany({ where: { tenantId: actor.tenantId, agreementId }, data: { isActive: false } });
  await releaseSpaces(tx, actor, a, "agreement_ended");
  await writeAudit(tx, actor, "agreement.end", "agreement", agreementId, {
    before: summary(a),
    after: { status: "ENDED", moveOutDate: input.moveOutDate.toISOString().slice(0, 10), ...(input.note ? { note: input.note } : {}) },
  });
  return {
    agreement: await getAgreement(tx, actor, agreementId),
    settlement: {
      outstanding: await outstandingFor(tx, actor.tenantId, agreementId),
      depositBalance: a.deposit?.balance.toFixed(2) ?? "0.00",
    },
  };
}

/**
 * DRAFT → CANCELLED, অথবা ভুল করে চালু করা ACTIVE → CANCELLED (কোনো invoice হয়নি, deposit
 * ফেরত দেওয়া হয়ে গেছে)। চলমান ভাড়া শেষ করতে cancel নয়, end ব্যবহার করুন।
 */
export async function cancelAgreement(tx: Tx, actor: TenantActor, agreementId: string, input: { version: number; reason: string }) {
  const a = await findScopedAgreement(tx, actor, agreementId);
  if (a.status === "ACTIVE") {
    const invoices = await tx.invoice.count({ where: { tenantId: actor.tenantId, agreementId } });
    if (invoices > 0) {
      throw new AppError(409, "ERR_AGREEMENT_HAS_INVOICES", "Conflict", "This agreement already has invoices. End it instead of cancelling.");
    }
    if (a.deposit && a.deposit.balance.gt(0)) {
      throw new AppError(409, "ERR_DEPOSIT_NOT_SETTLED", "Conflict", `Refund the deposit balance (${a.deposit.balance.toFixed(2)}) before cancelling.`);
    }
  }
  await transition(tx, a, "cancel", input.version, { cancelledAt: new Date(), cancelReason: input.reason });
  if (a.status === "ACTIVE") {
    await tx.agreementSpace.updateMany({ where: { tenantId: actor.tenantId, agreementId }, data: { isActive: false } });
    await tx.agreementCharge.updateMany({ where: { tenantId: actor.tenantId, agreementId }, data: { isActive: false } });
    await releaseSpaces(tx, actor, a, "agreement_cancelled");
  }
  await writeAudit(tx, actor, "agreement.cancel", "agreement", agreementId, { before: summary(a), after: { status: "CANCELLED", reason: input.reason } });
  return getAgreement(tx, actor, agreementId);
}

// ------------------------------------------------------------------ charges (P2-08)

/** চলমান/ড্রাফট চুক্তিতে নতুন recurring charge (যেমন মাঝপথে পার্কিং যোগ)। */
export async function addCharge(tx: Tx, actor: TenantActor, agreementId: string, input: ChargeLineInput) {
  const a = await findScopedAgreement(tx, actor, agreementId);
  if (!["DRAFT", "ACTIVE", "ENDING"].includes(a.status)) {
    throw new AppError(409, "ERR_INVALID_STATE", "Invalid State", `Cannot add charges to a ${a.status} agreement.`);
  }
  await assertChargeTypes(tx, actor.tenantId, [input]);
  const [row] = chargeRows(actor.tenantId, agreementId, a.startDate, [input]);
  if (row.startDate < a.startDate) throw new AppError(422, "ERR_VALIDATION", "Validation Error", "The charge cannot start before the agreement.");
  const charge = await tx.agreementCharge.create({ data: row, select: { id: true } });
  await writeAudit(tx, actor, "agreement.charge.add", "agreement", agreementId, {
    after: { chargeId: charge.id, chargeTypeId: input.chargeTypeId, amount: String(input.amount), frequency: input.frequency },
  });
  return getAgreement(tx, actor, agreementId);
}

/** Charge বন্ধ করা (মুছে নয়: আগের invoice এর ইতিহাস থাকে)। */
export async function endCharge(tx: Tx, actor: TenantActor, agreementId: string, chargeId: string, endDate: Date) {
  const a = await findScopedAgreement(tx, actor, agreementId);
  const charge = a.agreementChargesByAgreement.find((c) => c.id === chargeId);
  if (!charge) throw new AppError(404, "ERR_CHARGE_NOT_FOUND", "Not Found", "Charge not found on this agreement.");
  if (endDate < charge.startDate) throw new AppError(422, "ERR_VALIDATION", "Validation Error", "The end date is before the charge started.");
  await tx.agreementCharge.update({ where: { id: chargeId }, data: { endDate, isActive: false } });
  await writeAudit(tx, actor, "agreement.charge.end", "agreement", agreementId, { after: { chargeId, endDate: endDate.toISOString().slice(0, 10) } });
  return getAgreement(tx, actor, agreementId);
}

// ------------------------------------------------------------------ deposit (P2-09)

/**
 * Deposit লেনদেন (append-only) + ব্যালান্স একসাথে। কমানো লেখে `where balance >= amount`
 * দিয়ে, তাই সমান্তরাল দুটো refund মিলে ব্যালান্স ঋণাত্মক হতে পারে না (DB CHECK ও আছে)।
 */
async function addDepositTxn(
  tx: Tx,
  actor: TenantActor,
  depositId: string,
  input: { type: "RECEIVED" | "REFUNDED" | "FORFEITED"; amount: number; method?: string; reference?: string; reason?: string },
) {
  if (input.type === "RECEIVED") {
    await tx.deposit.update({ where: { id: depositId }, data: { balance: { increment: input.amount } } });
  } else {
    const taken = await tx.deposit.updateMany({ where: { id: depositId, balance: { gte: input.amount } }, data: { balance: { decrement: input.amount } } });
    if (taken.count !== 1) throw new AppError(409, "ERR_DEPOSIT_INSUFFICIENT", "Conflict", "The deposit balance is lower than this amount.");
  }
  const txn = await tx.depositTransaction.create({
    data: {
      tenantId: actor.tenantId,
      depositId,
      type: input.type,
      amount: input.amount,
      method: (input.method as Prisma.DepositTransactionCreateInput["method"]) ?? null,
      reference: input.reference ?? null,
      reason: input.reason ?? null,
      createdById: actor.userId,
    },
  });
  const owner = await tx.deposit.findUniqueOrThrow({ where: { id: depositId }, select: { agreement: { select: { propertyId: true } } } });
  await postDepositJournal(tx, actor, { txnId: txn.id, type: input.type, amount: input.amount, method: txn.method, propertyId: owner.agreement.propertyId });
  return txn;
}

export async function getDeposit(tx: Tx, actor: TenantActor, agreementId: string) {
  const a = await findScopedAgreement(tx, actor, agreementId);
  if (!a.deposit) throw new AppError(404, "ERR_DEPOSIT_NOT_FOUND", "Not Found", "The deposit is created when the agreement is activated.");
  const transactions = await tx.depositTransaction.findMany({
    where: { tenantId: actor.tenantId, depositId: a.deposit.id },
    orderBy: { createdAt: "asc" },
    select: { id: true, type: true, amount: true, method: true, reference: true, reason: true, createdAt: true, createdBy: { select: { id: true, name: true } } },
  });
  return { id: a.deposit.id, agreed: a.securityDeposit.toFixed(2), balance: a.deposit.balance.toFixed(2), transactions };
}

export async function recordDepositTxn(
  tx: Tx,
  actor: TenantActor,
  agreementId: string,
  input: { type: "RECEIVED" | "REFUNDED" | "FORFEITED"; amount: number; method?: string; reference?: string; reason?: string },
) {
  const a = await findScopedAgreement(tx, actor, agreementId);
  if (!a.deposit) throw new AppError(409, "ERR_DEPOSIT_NOT_FOUND", "Conflict", "Activate the agreement before recording deposit transactions.");
  if (input.type === "RECEIVED") {
    if (!["ACTIVE", "ENDING"].includes(a.status)) {
      throw new AppError(409, "ERR_INVALID_STATE", "Invalid State", "Deposits can only be received on running agreements.");
    }
    if (a.deposit.balance.plus(input.amount).gt(a.securityDeposit)) {
      throw new AppError(422, "ERR_DEPOSIT_EXCEEDS_AGREED", "Validation Error", `The agreed deposit is ${a.securityDeposit.toFixed(2)}; ${a.deposit.balance.toFixed(2)} is already held.`);
    }
  }
  const txn = await addDepositTxn(tx, actor, a.deposit.id, input);
  await writeAudit(tx, actor, `deposit.${input.type.toLowerCase()}`, "deposit", a.deposit.id, {
    after: { agreementId, transactionId: txn.id, amount: String(input.amount), ...(input.reason ? { reason: input.reason } : {}) },
  });
  return getDeposit(tx, actor, agreementId);
}

// ------------------------------------------------------------------ charge types

export async function listChargeTypes(tx: Tx, actor: TenantActor) {
  return tx.chargeType.findMany({ where: { tenantId: actor.tenantId }, orderBy: [{ isActive: "desc" }, { code: "asc" }] });
}

export async function createChargeType(
  tx: Tx,
  actor: TenantActor,
  input: { code: string; nameBn: string; nameEn: string; category: Prisma.ChargeTypeCreateInput["category"]; isTaxable: boolean },
) {
  const ct = await tx.chargeType.create({ data: { tenantId: actor.tenantId, ...input } });
  await writeAudit(tx, actor, "charge_type.create", "charge_type", ct.id, { after: { code: ct.code, category: ct.category } });
  return ct;
}

export async function updateChargeType(
  tx: Tx,
  actor: TenantActor,
  id: string,
  input: { nameBn?: string; nameEn?: string; isTaxable?: boolean; isActive?: boolean },
) {
  const before = await tx.chargeType.findFirst({ where: { id, tenantId: actor.tenantId } });
  if (!before) throw new AppError(404, "ERR_CHARGE_TYPE_NOT_FOUND", "Not Found", "Charge type not found.");
  if (before.code === "RENT" && input.isActive === false) {
    throw new AppError(409, "ERR_CHARGE_TYPE_REQUIRED", "Conflict", "The built-in RENT charge type is required for invoice generation and cannot be deactivated.");
  }
  const after = await tx.chargeType.update({ where: { id }, data: input });
  await writeAudit(tx, actor, "charge_type.update", "charge_type", id, {
    before: { nameEn: before.nameEn, isActive: before.isActive },
    after: { nameEn: after.nameEn, isActive: after.isActive },
  });
  return after;
}

export async function deleteChargeType(tx: Tx, actor: TenantActor, id: string) {
  const chargeType = await tx.chargeType.findFirst({ where: { id, tenantId: actor.tenantId } });
  if (!chargeType) throw new AppError(404, "ERR_CHARGE_TYPE_NOT_FOUND", "Not Found", "Charge type not found.");
  if (["RENT", "PARKING", "ELECTRICITY", "GAS", "LATE_FEE", "OTHER", "SERVICE_CHARGE", "WATER"].includes(chargeType.code)) {
    throw new AppError(409, "ERR_CHARGE_TYPE_SYSTEM", "Conflict", "Built-in charge types cannot be deleted.");
  }
  const [agreements, invoices] = await Promise.all([
    tx.agreementCharge.count({ where: { tenantId: actor.tenantId, chargeTypeId: id } }),
    tx.invoiceLine.count({ where: { tenantId: actor.tenantId, chargeTypeId: id } }),
  ]);
  if (agreements || invoices) {
    throw new AppError(409, "ERR_CHARGE_TYPE_IN_USE", "Conflict", "This charge type has agreement or invoice history. Deactivate it to keep the history intact.");
  }
  await tx.chargeType.delete({ where: { id } });
  await writeAudit(tx, actor, "charge_type.delete", "charge_type", id, { before: { code: chargeType.code, nameBn: chargeType.nameBn } });
}
