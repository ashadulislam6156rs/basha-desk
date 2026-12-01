// Billing integration (P2-11…P2-15)। আসল DB, প্রতিটি কেস rollback।
import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { parseListQuery } from "../../src/common/list-query.js";
import type { TenantActor } from "../../src/common/tenant-actor.js";
import { activateAgreement, createAgreement, endAgreement } from "../../src/modules/agreements/agreements.service.js";
import { agreementActivateSchema, agreementCreateSchema } from "../../src/modules/agreements/agreements.validation.js";
import {
  createManualInvoice,
  deleteDraftInvoice,
  generateForAgreement,
  getInvoice,
  issueInvoice,
  listInvoices,
  markOverdue,
  updateDraftInvoice,
  voidInvoice,
} from "../../src/modules/billing/invoices.service.js";
import { invoiceListFilterSchema, manualInvoiceCreateSchema, manualInvoiceUpdateSchema } from "../../src/modules/billing/invoices.validation.js";
import { createProperty } from "../../src/modules/properties/properties.service.js";
import { propertyCreateSchema } from "../../src/modules/properties/properties.validation.js";
import { inRollback, prisma, tenantFixture, type Tx } from "../helpers/db.js";

after(async () => {
  await prisma.$disconnect();
});

const d = (iso: string) => new Date(`${iso}T00:00:00Z`);
const codeOf = async (p: Promise<unknown>) => p.then(() => "ok", (e) => (e as { code?: string }).code ?? String(e));

/** চালু চুক্তি: ১৬ ডিসেম্বর ২০২৬ থেকে, A1 ১৫০০০ ভাড়া + মাসিক গ্যাস ১০৮০। */
async function leased(tx: Tx, over: Record<string, unknown> = {}) {
  const { owner, manager } = await tenantFixture(tx);
  const [rent, gas] = await Promise.all([
    tx.chargeType.create({ data: { tenantId: owner.tenantId, code: "RENT", nameBn: "ভাড়া", nameEn: "Rent", category: "RENT" } }),
    tx.chargeType.create({ data: { tenantId: owner.tenantId, code: "GAS", nameBn: "গ্যাস", nameEn: "Gas", category: "GAS" } }),
  ]);
  const property = await createProperty(tx, owner, propertyCreateSchema.parse({ name: "Rahman Villa", address: "Dhanmondi" }));
  const space = await tx.space.create({ data: { tenantId: owner.tenantId, propertyId: property.id, code: "A1", type: "FLAT", defaultRent: 15000 } });
  const renter = await tx.renter.create({ data: { tenantId: owner.tenantId, fullName: "Karim", phone: "+8801712345678" } });
  const draft = await createAgreement(
    tx,
    owner,
    agreementCreateSchema.parse({
      renterId: renter.id,
      spaces: [{ spaceId: space.id }],
      startDate: "2026-12-16",
      billingDay: 1,
      dueDays: 7,
      charges: [{ chargeTypeId: gas.id, amount: 1080 }],
      ...over,
    }),
  );
  const agreement = await activateAgreement(tx, owner, draft.id, agreementActivateSchema.parse({ version: draft.version }));
  return { owner, manager, rent, gas, property, space, renter, agreement };
}

const invoicesOf = (tx: Tx, agreementId: string) =>
  tx.invoice.findMany({
    where: { agreementId },
    orderBy: { periodStart: "asc" },
    select: { id: true, number: true, status: true, periodStart: true, periodEnd: true, issueDate: true, dueDate: true, total: true, source: true, version: true },
  });
const row = (i: Awaited<ReturnType<typeof invoicesOf>>[number]) =>
  `${i.number} ${i.periodStart.toISOString().slice(0, 10)}..${i.periodEnd.toISOString().slice(0, 10)} ${i.total.toFixed(2)} ${i.status}`;

describe("monthly invoice generation", () => {
  it("catches up from a mid-month start with proration, gap-free numbers per year, and SMS outbox", async () => {
    const r = await inRollback(async (tx) => {
      const w = await leased(tx);
      const created = await generateForAgreement(tx, w.owner, w.agreement.id, d("2027-02-05"));
      const invoices = await invoicesOf(tx, w.agreement.id);
      const lines = await tx.invoiceLine.findMany({ where: { invoiceId: invoices[0].id }, orderBy: { sort: "asc" }, select: { description: true, amount: true } });
      const outbox = await tx.notificationOutbox.count({ where: { tenantId: w.owner.tenantId, templateCode: "invoice.issued" } });
      return { created: created.length, invoices: invoices.map(row), lines: lines.map((l) => `${l.description} = ${l.amount}`), outbox, dueDate: invoices[0].dueDate };
    });
    assert.equal(r.created, 3);
    assert.deepEqual(r.invoices, [
      "INV-2026-000001 2026-12-16..2026-12-31 8299.36 ISSUED", // 16/31 days
      "INV-2027-000001 2027-01-01..2027-01-31 16080.00 ISSUED",
      "INV-2027-000002 2027-02-01..2027-02-28 16080.00 ISSUED",
    ]);
    assert.deepEqual(r.lines, ["Rent — A1 — Dec 2026 (16/31 days) = 7741.94", "Gas — Dec 2026 (16/31 days) = 557.42"]);
    assert.equal(r.dueDate.toISOString().slice(0, 10), "2026-12-23", "due = issue (start date) + 7");
    assert.equal(r.outbox, 3);
  });

  it("is idempotent: running again creates nothing", async () => {
    const r = await inRollback(async (tx) => {
      const w = await leased(tx);
      const first = await generateForAgreement(tx, w.owner, w.agreement.id, d("2027-01-10"));
      const second = await generateForAgreement(tx, w.owner, w.agreement.id, d("2027-01-10"));
      return { first: first.length, second: second.length, total: (await invoicesOf(tx, w.agreement.id)).length };
    });
    assert.deepEqual(r, { first: 2, second: 0, total: 2 });
  });

  it("the database refuses a second AUTO invoice for the same period", async () => {
    await assert.rejects(
      inRollback(async (tx) => {
        const w = await leased(tx);
        await generateForAgreement(tx, w.owner, w.agreement.id, d("2026-12-20"));
        await tx.invoice.create({
          data: {
            tenantId: w.owner.tenantId, propertyId: w.property.id, agreementId: w.agreement.id, renterId: w.renter.id, source: "AUTO",
            periodStart: d("2026-12-16"), periodEnd: d("2026-12-31"), dueDate: d("2026-12-23"), subtotal: 1, total: 1,
          },
        });
      }),
      /invoices_auto_once_per_period|Unique constraint/,
    );
  });

  it("move-out: void the full last month and regenerate a prorated one", async () => {
    const r = await inRollback(async (tx) => {
      const w = await leased(tx);
      await generateForAgreement(tx, w.owner, w.agreement.id, d("2027-01-05"));
      const ended = await endAgreement(tx, w.owner, w.agreement.id, { version: w.agreement.version, moveOutDate: d("2027-01-10") });
      const jan = (await invoicesOf(tx, w.agreement.id))[1];
      await voidInvoice(tx, w.owner, jan.id, { version: jan.version, reason: "Moved out on 10 Jan" });
      await generateForAgreement(tx, w.owner, w.agreement.id, d("2027-03-01"));
      return { status: ended.agreement.status, invoices: (await invoicesOf(tx, w.agreement.id)).map(row) };
    });
    assert.equal(r.status, "ENDED");
    assert.deepEqual(r.invoices, [
      "INV-2026-000001 2026-12-16..2026-12-31 8299.36 ISSUED",
      "INV-2027-000001 2027-01-01..2027-01-31 16080.00 VOID",
      "INV-2027-000002 2027-01-01..2027-01-10 5187.10 ISSUED", // (15000+1080) × 10/31
    ]);
  });

  it("marks unpaid invoices past their due date as OVERDUE", async () => {
    const r = await inRollback(async (tx) => {
      const w = await leased(tx);
      await generateForAgreement(tx, w.owner, w.agreement.id, d("2027-01-05"));
      const [dec] = await invoicesOf(tx, w.agreement.id);
      await tx.invoice.update({ where: { id: dec.id }, data: { paidAmount: 1000, status: "PARTIALLY_PAID" } });
      const marked = await markOverdue(tx, w.owner.tenantId, d("2027-01-09")); // Dec due 23 Dec, Jan due 8 Jan
      return { marked, statuses: (await invoicesOf(tx, w.agreement.id)).map((i) => i.status) };
    });
    assert.deepEqual(r, { marked: 2, statuses: ["OVERDUE", "OVERDUE"] });
  });
});

describe("issued invoices are immutable in the database", () => {
  const issuedInvoice = async (tx: Tx) => {
    const w = await leased(tx);
    await generateForAgreement(tx, w.owner, w.agreement.id, d("2026-12-20"));
    return { w, inv: (await invoicesOf(tx, w.agreement.id))[0] };
  };
  it("refuses to change the amount", async () => {
    await assert.rejects(
      inRollback(async (tx) => {
        const { inv } = await issuedInvoice(tx);
        await tx.invoice.update({ where: { id: inv.id }, data: { total: 1, subtotal: 1 } });
      }),
      /immutable/,
    );
  });
  it("refuses to add or change lines", async () => {
    await assert.rejects(
      inRollback(async (tx) => {
        const { w, inv } = await issuedInvoice(tx);
        await tx.invoiceLine.create({ data: { tenantId: w.owner.tenantId, invoiceId: inv.id, chargeTypeId: w.gas.id, description: "x", unitAmount: 1, amount: 1 } });
      }),
      /immutable/,
    );
  });
  it("refuses to delete", async () => {
    await assert.rejects(
      inRollback(async (tx) => {
        const { inv } = await issuedInvoice(tx);
        await tx.invoice.delete({ where: { id: inv.id } });
      }),
      /cannot be deleted/,
    );
  });
  it("refuses to reopen a void invoice", async () => {
    await assert.rejects(
      inRollback(async (tx) => {
        const { w, inv } = await issuedInvoice(tx);
        await voidInvoice(tx, w.owner, inv.id, { version: inv.version, reason: "Wrong" });
        await tx.invoice.update({ where: { id: inv.id }, data: { status: "ISSUED" } });
      }),
      /cannot be reopened/,
    );
  });
});

describe("manual invoices", () => {
  it("draft → edit → issue, with discount lines and half-up rounding", async () => {
    const r = await inRollback(async (tx) => {
      const w = await leased(tx);
      const draft = await createManualInvoice(
        tx,
        w.owner,
        manualInvoiceCreateSchema.parse({
          agreementId: w.agreement.id,
          periodStart: "2026-12-16",
          periodEnd: "2026-12-31",
          dueDate: "2026-12-31",
          lines: [
            { chargeTypeId: w.gas.id, description: "Electricity 123.5 units", quantity: "123.5", unitAmount: "8.25" }, // 1018.875 → 1018.88
            { chargeTypeId: w.gas.id, description: "Goodwill discount", unitAmount: "-18.88" },
          ],
        }),
      );
      const stale = await codeOf(updateDraftInvoice(tx, w.owner, draft.id, manualInvoiceUpdateSchema.parse({ version: draft.version + 5, notes: "x" })));
      const edited = await updateDraftInvoice(tx, w.owner, draft.id, manualInvoiceUpdateSchema.parse({ version: draft.version, notes: "December electricity" }));
      const issued = await issueInvoice(tx, w.owner, draft.id, edited.version, d("2026-12-20"));
      const editIssued = await codeOf(updateDraftInvoice(tx, w.owner, draft.id, manualInvoiceUpdateSchema.parse({ version: issued.version, notes: "y" })));
      return { draft, stale, issued, editIssued };
    });
    assert.equal(r.draft.status, "DRAFT");
    assert.equal(r.draft.number, null);
    assert.deepEqual(r.draft.lines.map((l) => l.amount.toFixed(2)), ["1018.88", "-18.88"]);
    assert.equal(r.draft.total.toFixed(2), "1000.00");
    assert.equal(r.stale, "ERR_INVOICE_VERSION_CONFLICT");
    assert.equal(r.issued.status, "ISSUED");
    assert.equal(r.issued.number, "INV-2026-000001");
    assert.equal(r.issued.notes, "December electricity");
    assert.equal(r.editIssued, "ERR_INVOICE_NOT_DRAFT");
  });

  it("rejects a negative total, and only drafts can be deleted", async () => {
    const r = await inRollback(async (tx) => {
      const w = await leased(tx);
      const negative = await codeOf(
        createManualInvoice(
          tx,
          w.owner,
          manualInvoiceCreateSchema.parse({ agreementId: w.agreement.id, periodStart: "2026-12-16", periodEnd: "2026-12-31", dueDate: "2026-12-31", lines: [{ chargeTypeId: w.gas.id, description: "Refund", unitAmount: "-5" }] }),
        ),
      );
      const draft = await createManualInvoice(
        tx,
        w.owner,
        manualInvoiceCreateSchema.parse({ agreementId: w.agreement.id, periodStart: "2026-12-16", periodEnd: "2026-12-31", dueDate: "2026-12-31", lines: [{ chargeTypeId: w.gas.id, description: "Repair", unitAmount: "500" }] }),
      );
      await deleteDraftInvoice(tx, w.owner, draft.id);
      return { negative, gone: await codeOf(getInvoice(tx, w.owner, draft.id)) };
    });
    assert.deepEqual(r, { negative: "ERR_INVOICE_NEGATIVE", gone: "ERR_INVOICE_NOT_FOUND" });
  });

  it("cannot void an invoice that already has payments", async () => {
    const r = await inRollback(async (tx) => {
      const w = await leased(tx);
      await generateForAgreement(tx, w.owner, w.agreement.id, d("2026-12-20"));
      const [inv] = await invoicesOf(tx, w.agreement.id);
      await tx.invoice.update({ where: { id: inv.id }, data: { paidAmount: 100, status: "PARTIALLY_PAID" } });
      return codeOf(voidInvoice(tx, w.owner, inv.id, { version: inv.version, reason: "Wrong" }));
    });
    assert.equal(r, "ERR_INVOICE_HAS_PAYMENTS");
  });
});

describe("invoice listing", () => {
  it("filters, totals and respects property scope", async () => {
    const r = await inRollback(async (tx) => {
      const w = await leased(tx);
      await generateForAgreement(tx, w.owner, w.agreement.id, d("2027-01-05"));
      const list = (actor: TenantActor, filter: Record<string, unknown> = {}) =>
        listInvoices(tx, actor, parseListQuery({}, ["dueDate"], "dueDate", "asc"), invoiceListFilterSchema.parse(filter));
      const all = await list(w.owner);
      const jan = await list(w.owner, { month: "2027-01" });
      const scoped = await list(w.manager);
      const direct = await codeOf(getInvoice(tx, w.manager, all.data[0].id));
      return { count: all.meta.total, totals: all.totals, jan: jan.data.map((i) => i.number), scoped: scoped.meta.total, direct };
    });
    assert.equal(r.count, 2);
    assert.deepEqual(r.totals, { billed: "24379.36", paid: "0.00", due: "24379.36" });
    assert.deepEqual(r.jan, ["INV-2027-000001"]);
    assert.equal(r.scoped, 0);
    assert.equal(r.direct, "ERR_INVOICE_NOT_FOUND");
  });
});
