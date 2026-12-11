import { describe, expect, it } from "vitest";
import {
  initialPicks,
  type PickOption,
  type PickPhoto,
  type PickVariant,
  photosForPicks,
  selectValue,
  settle,
  soldOutGiven,
  valuesFor,
} from "./option-picks";

// Renk (1): Kırmızı 10, Siyah 20. Beden (2): S 31, M 32, L 33.
const val = (id: number, name: string) => ({ id, name, hex_code: null, sold_out: false });
const renk: PickOption = {
  id: 1,
  name: "Renk",
  meaning: "colour",
  changes_photos: true,
  values: [val(10, "Kırmızı"), val(20, "Siyah")],
};
const beden: PickOption = {
  id: 2,
  name: "Beden",
  meaning: "size",
  changes_photos: false,
  values: [val(31, "S"), val(32, "M"), val(33, "L")],
};
const options = [renk, beden];
const v = (id: number, colour: number, size: number, available: number): PickVariant => ({
  id,
  option_value_ids: [colour, size],
  in_stock: available > 0,
});
// Kırmızı comes in S (sold out) and M; Siyah only in L.
const variants = [v(1, 10, 31, 0), v(2, 10, 32, 3), v(3, 20, 33, 2)];

describe("valuesFor", () => {
  it("lists only values some Variant has, given the earlier picks", () => {
    expect(valuesFor(options, variants, {}, 0).map((x) => x.id)).toEqual([10, 20]);
    expect(valuesFor(options, variants, { 1: 10 }, 1).map((x) => x.id)).toEqual([31, 32]);
    expect(valuesFor(options, variants, { 1: 20 }, 1).map((x) => x.id)).toEqual([33]);
  });
  it("marks a value sold out when none of its Variants can be bought", () => {
    const sizes = valuesFor(options, variants, { 1: 10 }, 1);
    expect(sizes.map((x) => [x.id, x.soldOut])).toEqual([
      [31, true],
      [32, false],
    ]);
    expect(valuesFor(options, variants, {}, 0).map((x) => x.soldOut)).toEqual([false, false]);
  });
});

describe("settle", () => {
  it("drops a pick that no Variant has with the earlier picks", () => {
    expect(settle(options, variants, { 1: 20, 2: 31 }).picks).toEqual({ 1: 20, 2: 33 });
  });
  it("picks an Option's only possible value by itself", () => {
    const s = settle(options, variants, { 1: 20 });
    expect(s.picks[2]).toBe(33);
    expect(s.variant?.id).toBe(3);
  });
  it("leaves a choice open and has no Variant until every Option is picked", () => {
    const s = settle(options, variants, { 1: 10 });
    expect(s.picks[2]).toBeNull();
    expect(s.variant).toBeUndefined();
    expect(s.missing?.name).toBe("Beden");
  });
  it("resolves the Variant once every Option is picked", () => {
    const s = settle(options, variants, { 1: 10, 2: 32 });
    expect(s.variant?.id).toBe(2);
    expect(s.missing).toBeUndefined();
  });
  it("has nothing to pick for a class with no Options: its one Variant", () => {
    const one = { id: 9, option_value_ids: [], in_stock: true };
    expect(settle([], [one], {}).variant?.id).toBe(9);
  });
});

describe("selectValue", () => {
  it("clears the later picks that the new choice makes impossible", () => {
    const next = selectValue(options, variants, { 1: 10, 2: 32 }, 0, 20);
    expect(next.picks).toEqual({ 1: 20, 2: 33 });
    expect(next.variant?.id).toBe(3);
  });
  it("keeps a later pick that still exists", () => {
    const more = [...variants, v(4, 20, 32, 1)];
    const next = selectValue(options, more, { 1: 10, 2: 32 }, 0, 20);
    expect(next.picks).toEqual({ 1: 20, 2: 32 });
  });
});

describe("initialPicks", () => {
  it("opens on the first in-stock Variant's first Option when the link names nothing", () => {
    expect(initialPicks(options, variants, {}).picks).toEqual({ 1: 10, 2: null });
  });
  it("keeps what a link names, however far down", () => {
    expect(initialPicks(options, variants, { values: { 1: 20 } }).picks).toEqual({ 1: 20, 2: 33 });
    const s = initialPicks(options, variants, { values: { 1: 10, 2: 31 } });
    expect(s.variant?.id).toBe(1);
    expect(s.variant?.in_stock).toBe(false);
  });
  it("ignores values that do not exist, never failing", () => {
    expect(initialPicks(options, variants, { values: { 1: 999, 2: 31 } }).picks[1]).toBe(10);
    expect(initialPicks(options, variants, { values: { 77: 1 } }).picks).toEqual({
      1: 10,
      2: null,
    });
  });
  it("reads an old size= link as the size Option's value of that name", () => {
    expect(initialPicks(options, variants, { size: "M" }).picks).toEqual({ 1: 10, 2: 32 });
    expect(initialPicks(options, variants, { size: 32 }).picks[2]).toBeNull();
    expect(initialPicks(options, variants, { size: "XL" }).picks[2]).toBeNull();
  });
});

describe("photosForPicks", () => {
  const photo = (id: number, option_value_id: number | null, is_primary = false): PickPhoto => ({
    id,
    option_value_id,
    is_primary,
  });
  const photos = [photo(1, null, true), photo(2, 10), photo(3, 10, true), photo(4, 20)];
  it("follows the value picked on the Photo-changing Option, primary first", () => {
    expect(photosForPicks(photos, options, { 1: 10 }).map((x) => x.id)).toEqual([3, 2]);
  });
  it("falls back to the shared photos, then to all", () => {
    expect(photosForPicks(photos, options, { 1: 99 }).map((x) => x.id)).toEqual([1]);
    expect(
      photosForPicks([photo(2, 10), photo(3, 20)], options, { 1: 99 }).map((x) => x.id),
    ).toEqual([2, 3]);
  });
  it("shows everything while nothing is picked or no Option changes the photos", () => {
    expect(photosForPicks(photos, options, {})).toHaveLength(4);
    const plain = options.map((o) => ({ ...o, changes_photos: false }));
    expect(photosForPicks(photos, plain, { 1: 10 })).toHaveLength(4);
  });
});

describe("soldOutGiven", () => {
  it("is true when nothing the picks leave open can be bought", () => {
    expect(soldOutGiven(options, variants, { 1: 10, 2: 31 })).toBe(true);
    expect(soldOutGiven(options, [v(1, 10, 31, 0), v(2, 10, 32, 0)], { 1: 10 })).toBe(true);
  });
  it("is false while some Variant left open can be bought", () => {
    expect(soldOutGiven(options, variants, { 1: 10 })).toBe(false);
    expect(soldOutGiven(options, variants, {})).toBe(false);
  });
});
