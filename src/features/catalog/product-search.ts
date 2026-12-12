import { z } from "zod";

/**
 * What a Variant link puts after a product address: one `o<option id>=<value id>` per Option (the
 * backend builds it, as `path` on each Variant; `option=` is taken, it means Attribute choices).
 * Old links carried `colour=<id>&size=<text>`: `colour` is read and ignored, `size` still
 * preselects the size Option. Anything unreadable counts as not given, so an old or mangled link
 * still opens the page.
 */
export type ProductSearch = {
  colour?: number;
  size?: string | number;
} & { [K in `o${number}`]?: number };

const positive = z.coerce.number().int().positive();
const optionKey = /^o[1-9]\d*$/;

export const productSearchSchema = z
  .looseObject({
    colour: positive.optional().catch(undefined),
    // The router reads `size=38` as a number. It stays one: turning it into text here would make
    // the server redirect every numbered link to `size=%2238%22`.
    size: z
      .union([z.string().min(1), z.number()])
      .optional()
      .catch(undefined),
  })
  .transform((raw): ProductSearch => {
    const out: ProductSearch = {};
    if (raw.colour !== undefined) out.colour = raw.colour;
    if (raw.size !== undefined) out.size = raw.size;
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
