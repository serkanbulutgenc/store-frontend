import { z } from "zod";

/**
 * What a Variant link puts after a product address: one `o<option id>=<value id>` per Option (the
 * backend builds it, as `path` on each Variant; `option=` is taken, it means Attribute choices).
 * Anything unreadable, and any other parameter (an old `colour=`
 * or `size=` link), counts as not given, so an old or mangled link still opens the page.
 */
export type ProductSearch = { [K in `o${number}`]?: number };

const positive = z.coerce.number().int().positive();
const optionKey = /^o[1-9]\d*$/;

export const productSearchSchema = z.looseObject({}).transform((raw): ProductSearch => {
  const out: ProductSearch = {};
  for (const [key, value] of Object.entries(raw)) {
    const id = optionKey.test(key) ? positive.safeParse(value) : undefined;
    if (id?.success) out[key as `o${number}`] = id.data;
  }
  return out;
});

/** The values a link names, by Option id. */
export function linkedValues(search: ProductSearch): Record<number, number> {
  const out: Record<number, number> = {};
  for (const [key, value] of Object.entries(search)) {
    if (optionKey.test(key) && typeof value === "number") out[Number(key.slice(1))] = value;
  }
  return out;
}
