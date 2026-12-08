import { z } from "zod";

/**
 * What a Variant link puts after a product address: `?colour=<id>&size=<text>` (the backend builds
 * it, as `path` on each Variant). Anything unreadable counts as not given, so an old or mangled
 * link still opens the page.
 */
export const productSearchSchema = z.object({
  colour: z.coerce.number().int().positive().optional().catch(undefined),
  // The router reads `size=38` as a number. It stays one: turning it into text here would make
  // the server redirect every numbered link to `size=%2238%22`.
  size: z
    .union([z.string().min(1), z.number()])
    .optional()
    .catch(undefined),
});

export type ProductSearch = z.infer<typeof productSearchSchema>;
