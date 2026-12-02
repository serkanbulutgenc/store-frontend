import { apiErrorToFormErrors, type FormErrors } from "@/features/admin/forms/api-errors";
import { ApiError } from "@/lib/api/errors";

/**
 * What the checkout form keeps of a refused placement. It never keeps an error under a name the
 * form has no input for: nothing could clear it, and it would block every later submit. So a
 * refused Voucher is dropped (the Voucher field shows it next to the code, and "Kuponsuz devam
 * et" must be able to place the order), and a republished page keeps only its message.
 */
export function checkoutSubmitErrors(error: unknown): FormErrors | undefined {
  if (error instanceof ApiError && error.code === "voucher_invalid") return undefined;
  const errors = apiErrorToFormErrors(error);
  if (error instanceof ApiError && error.code === "required_page_changed")
    return { ...errors, fields: {} };
  return errors;
}
