import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { toast } from "sonner";
import { ApiError } from "./api-error";
import { errorMessage } from "./error-messages";
import { tr } from "@/lib/ui-language";

/**
 * Backend এর ভুল ফর্মে দেখায়:
 * - 422 ERR_VALIDATION এর errors[].path যে ঘরের সাথে মেলে, সেই ঘরের নিচে লাল বার্তা।
 * - `fieldFor` এ দেওয়া code (যেমন ERR_SPACE_CODE_TAKEN → "code") সেই ঘরে।
 * - বাকি সব toast এ।
 */
export function showFormError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
  fieldFor: Partial<Record<string, Path<T>>> = {},
) {
  if (error instanceof ApiError) {
    const mapped = fieldFor[error.code];
    if (mapped) {
      setError(mapped, { type: "server", message: errorMessage(error) }, { shouldFocus: true });
      return;
    }
    if (error.code === "ERR_VALIDATION" && error.fields?.length) {
      let matched = 0;
      for (const f of error.fields) {
        const name = f.path.split(".")[0] as Path<T>;
        if (fields.includes(name)) {
          setError(name, { type: "server", message: f.message }, { shouldFocus: matched === 0 });
          matched++;
        }
      }
      if (matched === error.fields.length) return;
    }
  }
  toast.error(tr("সংরক্ষণ করা যায়নি", "Could not save"), { description: errorMessage(error) });
}
