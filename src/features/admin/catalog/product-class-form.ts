import { z } from "zod";
import type { components } from "../../../../api/specs/openapi-admin";
import { desiError } from "../shipping/desi";
import { ageGroupSchema, genderSchema } from "./audience";

type ProductClassOut = components["schemas"]["ProductClassOut"];

/** A KDV percentage typed as "10", "20,5" or "7.5": 0 to 100, at most two decimals. */
export function kdvError(value: string): string | null {
  const v = value.trim().replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(v)) return "KDV oranı bir sayı olmalı (örn. 10 veya 20).";
  return Number(v) <= 100 ? null : "KDV oranı 0 ile 100 arasında olmalı.";
}

export const classFormSchema = z.object({
  name: z.string().trim().min(1, "Ad gerekli.").max(128, "En fazla 128 karakter."),
  /** The picked Options as JSON: `[{ option_id, changes_photos }]`, in order. */
  options: z.string(),
  default_kdv_rate: z
    .string()
    .trim()
    .superRefine((v, ctx) => {
      const e = kdvError(v);
      if (e) ctx.addIssue({ code: "custom", message: e });
    })
    .transform((v) => v.replace(",", ".")),
  is_hygiene: z.enum(["true", "false"]),
  default_desi: z
    .string()
    .trim()
    .superRefine((v, ctx) => {
      const e = desiError(v);
      if (e) ctx.addIssue({ code: "custom", message: e });
    }),
  default_gender: genderSchema,
  default_age_group: ageGroupSchema,
});

export type ProductClassForm = z.infer<typeof classFormSchema>;

/** The create and edit body. An empty gender or age group is null, which removes it. */
export function toClassBody(v: ProductClassForm) {
  return {
    name: v.name,
    default_kdv_rate: v.default_kdv_rate,
    is_hygiene: v.is_hygiene === "true",
    default_desi: Number(v.default_desi),
    default_gender: v.default_gender || null,
    default_age_group: v.default_age_group || null,
  };
}

/** The Options cannot change once the class has Products (the API refuses it too). */
export function classLocks(row: ProductClassOut): Record<string, string> {
  return row.product_count
    ? { options: `Bu sınıfta ${row.product_count} ürün var; seçenekler değiştirilemez.` }
    : {};
}
