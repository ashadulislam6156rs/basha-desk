import type { Request, RequestHandler, Response } from "express";
import { Prisma } from "@prisma/client";
import { AppError } from "./app-error.js";
import { tenantActorOf, type TenantActor } from "./tenant-actor.js";
import { withTenantTransaction } from "../db/tenant-transaction.js";

type Tx = Prisma.TransactionClient;

/** ইউনিক constraint (P2002) ভাঙলে কোন 409 দেখাবে। */
export type UniqueConflict = { code: string; detail: string };

/**
 * DB স্তরের শেষ-সুরক্ষা constraint (CHECK/EXCLUDE, migration এ) ভাঙলে বোধগম্য 409।
 * সাধারণত অ্যাপ কোড আগেই আটকায়; এগুলো ঘটে সমান্তরাল request এ।
 */
const CONSTRAINT_ERRORS: Record<string, UniqueConflict> = {
  agreement_spaces_no_overlap_active: {
    code: "ERR_SPACE_DOUBLE_BOOKED",
    detail: "Another running agreement already covers this space for these dates.",
  },
  deposits_balance_chk: { code: "ERR_DEPOSIT_INSUFFICIENT", detail: "The deposit balance cannot go below zero." },
};

function constraintConflict(error: unknown): UniqueConflict | null {
  if (!(error instanceof Error)) return null;
  const text = `${error.message} ${JSON.stringify((error as { meta?: unknown }).meta ?? {})}`;
  for (const [name, conflict] of Object.entries(CONSTRAINT_ERRORS)) if (text.includes(name)) return conflict;
  return null;
}

/**
 * লগইন করা staff এর tenant transaction (RLS context সেট) এ কাজ চালায়।
 * Service গুলো transaction খোলে না; এই একটা জায়গা থেকেই খোলে।
 */
export async function runInTenant<T>(
  request: Request,
  response: Response,
  work: (tx: Tx, actor: TenantActor) => Promise<T>,
  conflict?: UniqueConflict,
): Promise<T> {
  const actor = tenantActorOf(request, response);
  try {
    return await withTenantTransaction(actor.tenantId, (tx) => work(tx, actor));
  } catch (error) {
    if (conflict && error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError(409, conflict.code, "Conflict", conflict.detail);
    }
    const dbRule = constraintConflict(error);
    if (dbRule) throw new AppError(409, dbRule.code, "Conflict", dbRule.detail);
    throw error;
  }
}

/**
 * ছোট route handler বানানোর shortcut:
 *   tenantHandler((req, tx, actor) => service(tx, actor, ...), { status: 201 })
 * ফলাফল `{ data }` হিসেবে যায়; `undefined` হলে 204।
 */
export function tenantHandler<T>(
  work: (request: Request, tx: Tx, actor: TenantActor) => Promise<T>,
  opts: { status?: number; conflict?: UniqueConflict; raw?: boolean } = {},
): RequestHandler {
  return async (request, response) => {
    const result = await runInTenant(request, response, (tx, actor) => work(request, tx, actor), opts.conflict);
    if (result === undefined) {
      response.status(204).end();
      return;
    }
    response.status(opts.status ?? 200).json(opts.raw ? result : { data: result });
  };
}
