import { z } from "zod";
import { SLUG_MAX } from "./rules";

export const TITLE_MAX = 200;
export const BODY_MAX = 200_000;

/** A draft may have no text yet; going live needs some (see `hasText`). */
export const pageFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Başlık boş olamaz.")
    .max(TITLE_MAX, `En fazla ${TITLE_MAX} karakter.`),
  body: z.string().trim().max(BODY_MAX, `En fazla ${BODY_MAX} karakter.`),
});

export type PageFormValues = z.infer<typeof pageFormSchema>;

/** Whether the text is enough to go live. */
export const hasText = (v: { body: string }) => v.body.trim().length > 0;

/** True when the form holds exactly the saved text (the API refuses an unchanged save). */
export function isUnchanged(values: PageFormValues, saved: { title: string; body: string }) {
  return values.title.trim() === saved.title.trim() && values.body.trim() === saved.body.trim();
}

/** Addresses of the Storefront's own screens. The API is the judge; this says so before saving. */
export const RESERVED_SLUGS = [
  "admin",
  "api",
  "ara",
  "collections",
  "hesap",
  "iletisim",
  "kampanyalar",
  "kategori",
  "media",
  "odeme",
  "search",
  "sepet",
  "siparis-onayi",
  "siparis-takip",
  "stok-bildirimi",
  "urun",
  "yasal",
];

/** One address; empty means "make one from the title". */
export const slugFormSchema = z.object({
  slug: z
    .string()
    .trim()
    .max(SLUG_MAX, `En fazla ${SLUG_MAX} karakter.`)
    .refine(
      (s) => s === "" || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s),
      "Adres küçük harf, rakam ve tek tire içermeli.",
    )
    .refine((s) => !RESERVED_SLUGS.includes(s), "Bu adres sistem tarafından kullanılıyor."),
});

export type SlugFormValues = z.infer<typeof slugFormSchema>;
