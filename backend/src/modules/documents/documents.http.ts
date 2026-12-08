import express, { type NextFunction, type Request, type RequestHandler, type Response } from "express";
import { AppError } from "../../common/app-error.js";
import { runInTenant } from "../../common/tenant-handler.js";
import type { TenantActor } from "../../common/tenant-actor.js";
import type { Prisma } from "@prisma/client";
import { MAX_BYTES } from "./documents.storage.js";

type Tx = Prisma.TransactionClient;

/** application/octet-stream body (renter upload এর মতো); নাম/ধরন header এ: x-document-name, x-document-mime */
export const rawFileBody: RequestHandler = (req, res, next) => {
  express.raw({ type: "application/octet-stream", limit: MAX_BYTES })(req, res, (error) => (error ? next(error) : next()));
};

export function uploadedFile(req: Request) {
  if (!Buffer.isBuffer(req.body)) throw new AppError(415, "ERR_DOCUMENT_BODY", "Unsupported Media Type", "Upload the file as application/octet-stream.");
  return { body: req.body, name: String(req.get("x-document-name") ?? "document"), mime: req.get("x-document-mime") ?? "" };
}

/** ডাউনলোড: service থেকে {filePath, document} নিয়ে ফাইল পাঠায়। */
export function downloadHandler(load: (req: Request, tx: Tx, actor: TenantActor) => Promise<{ filePath: string; document: { mimeType: string; originalName: string } }>): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const file = await runInTenant(req, res, (tx, actor) => load(req, tx, actor));
      res.setHeader("Content-Type", file.document.mimeType);
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      // storage root `.data/...` — dot-folder allow; filePath diskPath() দিয়ে root এ সীমাবদ্ধ
      res.download(file.filePath, file.document.originalName, { dotfiles: "allow" }, (error) => {
        if (error && !res.headersSent) next(error);
      });
    } catch (error) { next(error); }
  };
}
