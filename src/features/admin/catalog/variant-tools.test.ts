import { expect, it } from "vitest";
import type { VariantOut } from "./queries";
import type { ClassOption } from "./variant-tools";
import {
  choicesBody,
  gridChanges,
  gridLayout,
  invalidCells,
  missingCount,
  toggle,
  waitingCaption,
} from "./variant-tools";

const RENK: ClassOption = {
  id: 1,
  name: "Renk",
  meaning: "colour",
  changes_photos: true,
  values: [
    { id: 10, name: "Siyah", hex_code: "#000000", is_active: true },
    { id: 11, name: "Kırmızı", hex_code: "#ff0000", is_active: true },
  ],
};
const BEDEN: ClassOption = {
  id: 2,
  name: "Beden",
  meaning: "size",
  changes_photos: false,
  values: [
    { id: 20, name: "S", hex_code: null, is_active: true },
    { id: 21, name: "M", hex_code: null, is_active: true },
    { id: 22, name: "L", hex_code: null, is_active: true },
  ],
};
const KUMAS: ClassOption = {
  id: 3,
  name: "Kumaş",
  meaning: "material",
  changes_photos: false,
  values: [
    { id: 30, name: "Pamuk", hex_code: null, is_active: true },
    { id: 31, name: "Keten", hex_code: null, is_active: true },
  ],
};

/** A Variant with these value ids, one per Option given, in that order. */
const v = (id: number, options: ClassOption[], valueIds: number[], onHand: number): VariantOut =>
  ({
    id,
    options: options.map((o, i) => {
      const value = o.values.find((x) => x.id === valueIds[i]);
      return {
        option_id: o.id,
        value_id: value?.id,
        name: o.name,
        value: value?.name,
        meaning: o.meaning,
        hex_code: value?.hex_code ?? null,
      };
    }),
    stock: { on_hand: onHand, allocated: 0, waiting: 0 },
  }) as VariantOut;

const two = [RENK, BEDEN];
const variants = [v(1, two, [10, 20], 5), v(2, two, [10, 21], 5), v(3, two, [11, 21], 0)];

it("lays two Options out as the first Option's values by the last Option's", () => {
  const grid = gridLayout(variants, two);
  expect(grid.heading).toBe("Renk");
  expect(grid.columns.map((c) => c.name)).toEqual(["S", "M"]);
  expect(grid.rows.map((r) => r.label)).toEqual(["Siyah", "Kırmızı"]);
  expect(grid.rows[0]?.hex).toBe("#000000");
  expect(grid.rows.map((r) => r.cells.map((c) => c?.id))).toEqual([
    [1, 2],
    [undefined, 3],
  ]);
});

it("lays three Options out with a row per combination of the first two", () => {
  const three = [RENK, KUMAS, BEDEN];
  const all = [
    v(1, three, [10, 31, 21], 1),
    v(2, three, [10, 30, 20], 1),
    v(3, three, [11, 30, 20], 1),
  ];
  const grid = gridLayout(all, three);
  expect(grid.heading).toBe("Renk · Kumaş");
  expect(grid.columns.map((c) => c.name)).toEqual(["S", "M"]);
  // Class order: Siyah before Kırmızı, and within a colour Pamuk before Keten.
  expect(grid.rows.map((r) => r.label)).toEqual([
    "Siyah · Pamuk",
    "Siyah · Keten",
    "Kırmızı · Pamuk",
  ]);
  expect(grid.rows.map((r) => r.cells.map((c) => c?.id))).toEqual([
    [2, undefined],
    [undefined, 1],
    [3, undefined],
  ]);
});

it("lays one Option out as one row per value and a single stock column", () => {
  const grid = gridLayout([v(1, [KUMAS], [31], 2), v(2, [KUMAS], [30], 3)], [KUMAS]);
  expect(grid.columns.map((c) => c.name)).toEqual(["Stok"]);
  expect(grid.rows.map((r) => [r.label, r.cells[0]?.id])).toEqual([
    ["Pamuk", 2],
    ["Keten", 1],
  ]);
  expect(grid.rows[0]?.hex).toBeNull();
});

it("lays a class with no Options out as one row", () => {
  const grid = gridLayout([v(1, [], [], 4)], []);
  expect(grid.rows).toHaveLength(1);
  expect(grid.rows[0]?.cells[0]?.id).toBe(1);
});

it("turns only edited, changed cells into deltas", () => {
  const draft = { 1: "7", 2: "5", 3: "" };
  expect(gridChanges(variants, draft)).toEqual([{ variant_id: 1, delta: 2 }]);
  expect(gridChanges(variants, { 1: "3", 2: "0", 3: "4" })).toEqual([
    { variant_id: 1, delta: -2 },
    { variant_id: 2, delta: -5 },
    { variant_id: 3, delta: 4 },
  ]);
});

it("sends nothing for an untouched grid and skips junk", () => {
  expect(gridChanges(variants, {})).toEqual([]);
  expect(gridChanges(variants, { 1: "-1", 2: "abc" })).toEqual([]);
  expect(invalidCells(variants, { 1: "-1", 2: "abc", 3: "4", 4: " ", 5: "1" })).toEqual([1, 2, 4]);
  expect(invalidCells(variants, { 3: "100001" })).toEqual([3]);
});

it("toggles and counts missing combinations", () => {
  expect(toggle([1, 2], 2)).toEqual([1]);
  expect(toggle([1], 3)).toEqual([1, 3]);
  expect(missingCount(variants, two, { 1: [10, 11], 2: [20, 21] })).toEqual({ total: 4, fresh: 1 });
  expect(missingCount(variants, two, { 1: [10, 11], 2: [] })).toEqual({ total: 0, fresh: 0 });
  expect(choicesBody(two, { 1: [10] })).toEqual([
    { option_id: 1, value_ids: [10] },
    { option_id: 2, value_ids: [] },
  ]);
});

it("captions the Shoppers waiting on a Variant, and nothing for none", () => {
  expect(waitingCaption(3)).toBe("3 bekliyor");
  expect(waitingCaption(0)).toBeNull();
});
