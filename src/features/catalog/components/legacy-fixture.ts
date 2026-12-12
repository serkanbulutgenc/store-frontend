import type { ProductSearch } from "../product-search";

type Colour = { id: number; name: string; hex_code: string; sold_out?: boolean };
type LegacyVariant = { colour: Colour | null; size: string; in_stock: boolean; path?: string };
type LegacyProduct = { colours: Colour[]; variants: LegacyVariant[] };

const RENK = 1;
const BEDEN = 2;

/** Value ids of the sizes in a Product's Variants, in order of first appearance. */
function sizeIds(product: LegacyProduct): Map<string, number> {
  const ids = new Map<string, number>();
  for (const v of product.variants) if (!ids.has(v.size)) ids.set(v.size, 100 + ids.size);
  return ids;
}

/**
 * Test fixtures describe a Product by colour and size. This adds what the page reads now: a Renk
 * Option (colour ids are the value ids) and a Beden Option, each Variant's value ids and its
 * `o<id>=<id>` link.
 */
export function optioned<T extends LegacyProduct>(product: T) {
  const sizes = sizeIds(product);
  return {
    ...product,
    options: [
      {
        id: RENK,
        name: "Renk",
        meaning: "colour",
        changes_photos: true,
        values: product.colours.map((c) => ({
          id: c.id,
          name: c.name,
          hex_code: c.hex_code,
          sold_out: c.sold_out ?? false,
        })),
      },
      {
        id: BEDEN,
        name: "Beden",
        meaning: "size",
        changes_photos: false,
        values: [...sizes].map(([name, id]) => ({ id, name, hex_code: null, sold_out: false })),
      },
    ],
    variants: product.variants.map((v) => ({
      ...v,
      option_value_ids: [v.colour?.id ?? 0, sizes.get(v.size) ?? 0],
      path: `/urun/elbise?o${RENK}=${v.colour?.id}&o${BEDEN}=${sizes.get(v.size)}`,
    })),
  };
}

/** The search a Variant link for this colour and size carries. */
export function linkTo(
  product: LegacyProduct,
  named: { colour?: number; size?: string | number },
): ProductSearch {
  const out: ProductSearch = {};
  if (named.colour !== undefined) out[`o${RENK}`] = named.colour;
  const id = named.size === undefined ? undefined : sizeIds(product).get(String(named.size));
  if (id !== undefined) out[`o${BEDEN}`] = id;
  return out;
}
