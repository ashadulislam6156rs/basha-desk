"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useT } from "@/lib/ui-language";

/**
 * UI Spec §6.6: কনফার্ম ডায়ালগ। destructive হলে লাল বাটন, আর backdrop ক্লিকে বন্ধ হয় না।
 * requireReason দিলে কারণ বাধ্যতামূলক (যেমন invoice VOID, চুক্তি বাতিল)।
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive,
  requireReason,
  reasonLabel,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: string;
  destructive?: boolean;
  requireReason?: boolean;
  reasonLabel?: string;
  pending?: boolean;
  onConfirm: (reason?: string) => void | Promise<void>;
}) {
  const { t } = useT();
  const [reason, setReason] = useState("");
  const reasonOk = !requireReason || reason.trim().length >= 3;

  return (
    <Dialog
      open={open}
      onOpenChange={(next, details) => {
        // destructive: বাইরে ক্লিকে বন্ধ নয়
        if (!next && destructive && details?.reason === "outside-press") return;
        if (!next) setReason("");
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md" showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {requireReason && (
          <div className="space-y-2">
            <Label htmlFor="confirm-reason">{reasonLabel ?? t("কারণ", "Reason")} *</Label>
            <textarea
              id="confirm-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={500}
              className="w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
            {t("বাতিল", "Cancel")}
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            className={destructive ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : undefined}
            disabled={pending || !reasonOk}
            onClick={() => onConfirm(requireReason ? reason.trim() : undefined)}
          >
            {pending ? t("অপেক্ষা করুন…", "Please wait…") : (confirmLabel ?? t("নিশ্চিত করুন", "Confirm"))}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
