/**
 * Pure rules of the Option pickers: which values each Option offers given the earlier choices,
 * what a link opens the page on, and which Photos follow the choice. A Variant's
 * `option_value_ids` run in the class's Option order, the same order as `options`.
 */

export type PickValue = { id: number; name: string; hex_code: string | null; sold_out: boolean };
export type PickOption = {
  id: number;
  name: string;
  meaning: string;
  changes_photos: boolean;
  values: PickValue[];
};
export type PickVariant = { id: number; option_value_ids: number[]; in_stock: boolean };
export type PickPhoto = { id: number; option_value_id: number | null; is_primary: boolean };

/** Option id to the picked value id, or null while that Option is still open. */
export type Picks = Record<number, number | null>;

export type OfferedValue = PickValue & { soldOut: boolean };

export type Settled<V extends PickVariant> = {
  picks: Picks;
  /** The Variant, once every Option is picked. */
  variant: V | undefined;
  /** The first Option still to choose. */
  missing: PickOption | undefined;
};

function consistent(variants: PickVariant[], options: PickOption[], picks: Picks, upTo: number) {
  return variants.filter((v) =>
    options.slice(0, upTo).every((o, i) => {
      const picked = picks[o.id];
      return picked == null || v.option_value_ids[i] === picked;
    }),
  );
}

/** The values of one Option that some Variant has with the earlier picks, in the Option's order. */
export function valuesFor(
  options: PickOption[],
  variants: PickVariant[],
  picks: Picks,
  index: number,
): OfferedValue[] {
  const own = consistent(variants, options, picks, index);
  return (options[index]?.values ?? [])
    .filter((value) => own.some((v) => v.option_value_ids[index] === value.id))
    .map((value) => ({
      ...value,
      soldOut: !own.some((v) => v.option_value_ids[index] === value.id && v.in_stock),
    }));
}

/**
 * Drop picks the earlier ones make impossible, pick an Option's only possible value, and find
 * the Variant once everything is picked.
 */
export function settle<V extends PickVariant>(
  options: PickOption[],
  variants: V[],
  wanted: Picks,
): Settled<V> {
  const picks: Picks = {};
  options.forEach((option, i) => {
    const offered = valuesFor(options, variants, picks, i);
    const want = wanted[option.id];
    if (want != null && offered.some((x) => x.id === want)) picks[option.id] = want;
    else picks[option.id] = (offered.length === 1 ? offered[0]?.id : undefined) ?? null;
  });
  const missing = options.find((o) => picks[o.id] == null);
  const variant = missing
    ? undefined
    : variants.find((v) => options.every((o, i) => v.option_value_ids[i] === picks[o.id]));
  return { picks, variant, missing };
}

/** The Shopper chose `valueId` for the Option at `index`; later picks stay if still possible. */
export function selectValue<V extends PickVariant>(
  options: PickOption[],
  variants: V[],
  picks: Picks,
  index: number,
  valueId: number,
): Settled<V> {
  const option = options[index];
  return settle(options, variants, option ? { ...picks, [option.id]: valueId } : picks);
}

/**
 * What a product page opens on: the values a link names (`values`, by Option id), an old
 * `size=` link read as the size Option's value of that name, and otherwise the first Option's
 * value of the first in-stock Variant. Anything that does not exist is dropped, never an error,
 * so an outdated link still opens the page. A sold-out Variant is kept as named.
 */
export function initialPicks<V extends PickVariant>(
  options: PickOption[],
  variants: V[],
  link: { values?: Record<number, number>; size?: string | number },
): Settled<V> {
  const wanted: Picks = {};
  for (const option of options) {
    const named = link.values?.[option.id];
    if (named !== undefined && option.values.some((x) => x.id === named)) wanted[option.id] = named;
  }
  const sizeOption = options.find((o) => o.meaning === "size");
  if (sizeOption && link.size !== undefined && wanted[sizeOption.id] === undefined) {
    const found = sizeOption.values.find((x) => x.name === String(link.size));
    if (found) wanted[sizeOption.id] = found.id;
  }
  const first = options[0];
  if (first && wanted[first.id] === undefined) {
    const start = variants.find((v) => v.in_stock) ?? variants[0];
    const startValue = start?.option_value_ids[0];
    if (startValue !== undefined) wanted[first.id] = startValue;
  }
  return settle(options, variants, wanted);
}

const primaryFirst = <T extends PickPhoto>(photos: T[]) =>
  [...photos].sort((a, b) => Number(b.is_primary) - Number(a.is_primary));

/**
 * The picked value's photos on the Option that changes the Photos; the shared ones when it has
 * none; everything while nothing is picked or no Option changes the Photos.
 */
export function photosForPicks<T extends PickPhoto>(
  photos: T[],
  options: PickOption[],
  picks: Picks,
): T[] {
  const option = options.find((o) => o.changes_photos);
  const picked = option ? picks[option.id] : null;
  if (picked == null) return primaryFirst(photos);
  const own = photos.filter((p) => p.option_value_id === picked);
  if (own.length) return primaryFirst(own);
  const shared = photos.filter((p) => p.option_value_id === null);
  return primaryFirst(shared.length ? shared : photos);
}

/** True when every Variant the picks leave open is sold out (and at least one is left open). */
export function soldOutGiven(options: PickOption[], variants: PickVariant[], picks: Picks) {
  const open = consistent(variants, options, picks, options.length);
  return open.length > 0 && open.every((v) => !v.in_stock);
}
