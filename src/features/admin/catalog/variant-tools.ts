import type { ProductOut, VariantOut } from "./queries";

/** One Option of the Product's class, with the values a Variant can take. */
export type ClassOption = ProductOut["product_class"]["options"][number];

/** A Variant's value of one Option, or undefined if it has none. */
export function valueFor(variant: VariantOut, optionId: number) {
  return variant.options.find((o) => o.option_id === optionId);
}

export type GridRow = {
  key: string;
  label: string;
  /** The swatch of the row's colour value, when it has one. */
  hex: string | null;
  /** One entry per column; a missing Variant has no cell. */
  cells: (VariantOut | undefined)[];
};

export type GridLayout = {
  /** What the row labels are: the Options before the last, as the first header. */
  heading: string;
  columns: { id: number; name: string }[];
  rows: GridRow[];
};

/**
 * The stock grid for one to three Options: the last Option's values are the columns, every
 * combination of the earlier Options' values that has a Variant is a row ("Siyah · Pamuk"). With
 * one Option the values are the rows and there is a single "Stok" column; with none, one row.
 * Only values in use are shown, in the class's order.
 */
export function gridLayout(variants: VariantOut[], options: ClassOption[]): GridLayout {
  const rank = (option: ClassOption, valueId: number) =>
    option.values.findIndex((x) => x.id === valueId);
  const rowOptions = options.length > 1 ? options.slice(0, -1) : options;
  const last = options.length > 1 ? options[options.length - 1] : undefined;

  const columns = last
    ? last.values
        .filter((x) => variants.some((v) => valueFor(v, last.id)?.value_id === x.id))
        .map((x) => ({ id: x.id, name: x.name }))
    : [{ id: 0, name: "Stok" }];

  const found = new Map<string, number[]>();
  for (const v of variants) {
    const ids = rowOptions.map((o) => valueFor(v, o.id)?.value_id ?? 0);
    found.set(ids.join("|"), ids);
  }
  const ordered = [...found.entries()].sort(([, a], [, b]) => {
    for (const [i, o] of rowOptions.entries()) {
      const d = rank(o, a[i] ?? 0) - rank(o, b[i] ?? 0);
      if (d !== 0) return d;
    }
    return 0;
  });

  const rows = ordered.map(([key, ids]) => {
    const names = rowOptions.flatMap((o, i) => {
      const value = o.values.find((x) => x.id === ids[i]);
      return value ? [value.name] : [];
    });
    const colour = rowOptions.flatMap((o, i) =>
      o.meaning === "colour" ? [o.values.find((x) => x.id === ids[i])?.hex_code ?? null] : [],
    )[0];
    const rowVariants = variants.filter(
      (v) => rowOptions.map((o) => valueFor(v, o.id)?.value_id ?? 0).join("|") === key,
    );
    return {
      key,
      label: names.join(" · "),
      hex: colour ?? null,
      cells: columns.map((c) =>
        last ? rowVariants.find((v) => valueFor(v, last.id)?.value_id === c.id) : rowVariants[0],
      ),
    };
  });
  return { heading: rowOptions.map((o) => o.name).join(" · "), columns, rows };
}

/** The API's bounds for one stock change and for opening stock. */
export const MAX_DELTA = 100000;
const WHOLE = /^\d+$/;

export function isWhole(text: string) {
  return WHOLE.test(text.trim());
}

/** A price as the API takes it: digits with exactly two decimals. */
export function isPrice(text: string) {
  return /^\d+\.\d{2}$/.test(text.trim());
}

/** What the grid holds while editing: the typed text per Variant id (absent = untouched). */
export type GridDraft = Record<number, string>;

/**
 * The changed cells as stock deltas. Untouched, blank, unparseable and unchanged cells
 * are left out, so saving an unedited grid sends nothing.
 */
export function gridChanges(variants: VariantOut[], draft: GridDraft) {
  const cells: { variant_id: number; delta: number }[] = [];
  for (const v of variants) {
    const text = draft[v.id]?.trim();
    if (text === undefined || !isWhole(text)) continue;
    const delta = Number(text) - v.stock.on_hand;
    if (delta !== 0) cells.push({ variant_id: v.id, delta });
  }
  return cells;
}

/** Cells that are not a whole number, or whose change is beyond what one save allows. */
export function invalidCells(variants: VariantOut[], draft: GridDraft) {
  const onHand = new Map(variants.map((v) => [v.id, v.stock.on_hand]));
  return Object.entries(draft)
    .filter(([id, t]) => {
      if (!isWhole(t)) return true;
      return Math.abs(Number(t) - (onHand.get(Number(id)) ?? 0)) > MAX_DELTA;
    })
    .map(([id]) => Number(id));
}

/** The grid caption for Shoppers waiting on a Variant (confirmed only, never addresses); none for 0. */
export function waitingCaption(waiting: number) {
  return waiting > 0 ? `${waiting} bekliyor` : null;
}

/** Toggle `value` in a selection list, keeping first-chosen order. */
export function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
}

/** The values chosen for each Option (by Option id) a generator request combines. */
export type Choices = Record<number, number[]>;

function combinations(options: ClassOption[], chosen: Choices): number[][] {
  let out: number[][] = [[]];
  for (const o of options) {
    const ids = chosen[o.id] ?? [];
    out = out.flatMap((head) => ids.map((id) => [...head, id]));
  }
  return out;
}

/** How many Variants a selection combines, and how many of them do not exist yet. */
export function missingCount(variants: VariantOut[], options: ClassOption[], chosen: Choices) {
  const have = new Set(
    variants.map((v) => options.map((o) => valueFor(v, o.id)?.value_id ?? 0).join("|")),
  );
  const all = combinations(options, chosen);
  return { total: all.length, fresh: all.filter((c) => !have.has(c.join("|"))).length };
}

/** The generator's request body: one entry per Option of the class. */
export function choicesBody(options: ClassOption[], chosen: Choices) {
  return options.map((o) => ({ option_id: o.id, value_ids: chosen[o.id] ?? [] }));
}
