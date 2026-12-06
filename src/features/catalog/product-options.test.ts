import { describe, expect, it } from "vitest";
import {
  addLabel,
  canAddToBasket,
  defaultColourId,
  findVariant,
  initialSelection,
  type OptPhoto,
  type OptVariant,
  photosForColour,
  resolveSelection,
  singleVariant,
  sizesForColour,
  soleVariant,
  stockLabel,
} from "./product-options";

const sw = (id: number) => ({ id, name: `c${id}`, hex_code: "#000000" });
const v = (
  id: number,
  colour: number,
  size: string,
  available: number,
  remaining: number | null = null,
): OptVariant => ({
  id,
  colour: sw(colour),
  size,
  available,
  in_stock: available > 0,
  remaining,
});
const p = (id: number, colour_id: number | null, is_primary = false): OptPhoto => ({
  id,
  colour_id,
  is_primary,
});

describe("photosForColour", () => {
  const photos = [p(1, null), p(2, 10), p(3, 20, true), p(4, 10, true)];

  it("shows only the selected colour's photos, primary first", () => {
    expect(photosForColour(photos, 10).map((x) => x.id)).toEqual([4, 2]);
  });
  it("falls back to shared photos when the colour has none", () => {
    expect(photosForColour(photos, 99).map((x) => x.id)).toEqual([1]);
  });
  it("falls back to every photo when there are no shared ones either", () => {
    expect(photosForColour([p(2, 10), p(3, 20)], 99).map((x) => x.id)).toEqual([2, 3]);
  });
  it("shows everything when no colour is selected", () => {
    expect(photosForColour(photos, null)).toHaveLength(4);
  });
});

describe("sizesForColour", () => {
  const variants = [v(1, 10, "M", 3), v(2, 10, "S", 0), v(3, 20, "S", 1)];
  it("lists that colour's sizes with their stock state", () => {
    expect(sizesForColour(variants, 10)).toEqual([
      { size: "M", variantId: 1, inStock: true },
      { size: "S", variantId: 2, inStock: false },
    ]);
  });
});

describe("findVariant", () => {
  const variants = [v(1, 10, "M", 3), v(2, 20, "M", 0)];
  it("finds by colour and size", () => {
    expect(findVariant(variants, 20, "M")?.id).toBe(2);
    expect(findVariant(variants, 20, "L")).toBeUndefined();
    expect(findVariant(variants, 10, null)).toBeUndefined();
  });
});

describe("soleVariant", () => {
  const variants = [v(1, 10, "Std", 3), v(2, 20, "M", 3), v(3, 20, "L", 1)];
  it("is the colour's only variant: a one-size colour needs no size choice", () => {
    expect(soleVariant(variants, 10)?.id).toBe(1);
  });
  it("is none when the colour has several sizes, even if other colours are one-size", () => {
    expect(soleVariant(variants, 20)).toBeUndefined();
  });
  it("is none without a colour or for an unknown colour", () => {
    expect(soleVariant(variants, null)).toBeUndefined();
    expect(soleVariant(variants, 99)).toBeUndefined();
  });
  it("still returns a sold-out only variant so the button can say Tükendi", () => {
    expect(soleVariant([v(1, 10, "Std", 0)], 10)?.in_stock).toBe(false);
  });
});

describe("resolveSelection", () => {
  const variants = [v(1, 10, "Std", 3), v(2, 20, "M", 3), v(3, 20, "L", 1)];
  it("picks a one-size colour's variant with no size chosen", () => {
    const sel = resolveSelection(variants, 10, null);
    expect(sel.variant?.id).toBe(1);
    expect(sel.size).toBe("Std");
    expect(sel.needsSize).toBe(false);
  });
  it("asks for a size on a multi-size colour until one is chosen", () => {
    expect(resolveSelection(variants, 20, null)).toMatchObject({
      variant: undefined,
      needsSize: true,
    });
    expect(resolveSelection(variants, 20, "L").variant?.id).toBe(3);
  });
  it("drops a size the newly picked colour does not have", () => {
    expect(resolveSelection(variants, 20, "Std")).toMatchObject({ size: null, variant: undefined });
  });
  it("needs no size when the colour has no variants at all", () => {
    expect(resolveSelection(variants, null, null).needsSize).toBe(false);
  });
});

describe("defaultColourId", () => {
  it("prefers the first colour that has stock", () => {
    expect(defaultColourId([v(1, 10, "M", 0), v(2, 20, "M", 2)])).toBe(20);
  });
  it("falls back to the first colour when all are sold out", () => {
    expect(defaultColourId([v(1, 10, "M", 0), v(2, 20, "M", 0)])).toBe(10);
  });
  it("is null without variants", () => {
    expect(defaultColourId([])).toBeNull();
  });
});

describe("canAddToBasket", () => {
  it("needs a selected, in-stock variant", () => {
    expect(canAddToBasket(undefined)).toBe(false);
    expect(canAddToBasket(v(1, 10, "M", 0))).toBe(false);
    expect(canAddToBasket(v(1, 10, "M", 2))).toBe(true);
  });
});

describe("stockLabel", () => {
  it("says Tükendi when sold out, Son N adet when low, nothing otherwise", () => {
    expect(stockLabel(v(1, 10, "M", 0))).toBe("Tükendi");
    expect(stockLabel(v(1, 10, "M", 2, 2))).toBe("Son 2 adet");
    expect(stockLabel(v(1, 10, "M", 9))).toBeNull();
    expect(stockLabel(undefined)).toBeNull();
  });
});

describe("singleVariant", () => {
  it("is the Variant of a Single-Variant Product", () => {
    expect(singleVariant([v(1, 10, "STD", 3)])?.id).toBe(1);
  });
  it("is nothing when a Colour has several Sizes", () => {
    expect(singleVariant([v(1, 10, "S", 3), v(2, 10, "M", 3)])).toBeUndefined();
  });
  it("is nothing for a One-size Product with several Colours", () => {
    expect(singleVariant([v(1, 10, "STD", 3), v(2, 20, "STD", 3)])).toBeUndefined();
  });
  it("is nothing without Variants", () => {
    expect(singleVariant([])).toBeUndefined();
  });
});

describe("addLabel", () => {
  it("asks for a size while one is needed", () => {
    expect(addLabel(undefined, true)).toBe("Beden seçin");
  });
  it("says Tükendi for a sold-out Variant", () => {
    expect(addLabel(v(1, 10, "S", 0), false)).toBe("Tükendi");
  });
  it("offers to add an in-stock Variant", () => {
    expect(addLabel(v(1, 10, "S", 3), false)).toBe("Sepete ekle");
  });
});

describe("initialSelection", () => {
  const variants = [v(1, 10, "S", 0), v(2, 10, "M", 3), v(3, 20, "S", 5), v(4, 20, "M", 0)];

  it("takes the colour and size a link names", () => {
    expect(initialSelection(variants, { colour: 20, size: "M" })).toEqual({
      colourId: 20,
      size: "M",
    });
  });
  it("keeps a sold-out Variant as chosen, so the page can say so", () => {
    const pick = initialSelection(variants, { colour: 10, size: "S" });
    expect(pick).toEqual({ colourId: 10, size: "S" });
    expect(resolveSelection(variants, pick.colourId, pick.size).variant?.in_stock).toBe(false);
  });
  it("takes only the colour when no size is named", () => {
    expect(initialSelection(variants, { colour: 20 })).toEqual({ colourId: 20, size: null });
  });
  it("falls back to the default colour for an unknown or missing colour", () => {
    // 10 has the first in-stock Variant (id 2).
    for (const wanted of [{ colour: 99 }, { colour: 99, size: "M" }, {}, { size: "M" }])
      expect(initialSelection(variants, wanted).colourId).toBe(10);
  });
  it("drops a size the colour does not have", () => {
    expect(initialSelection(variants, { colour: 20, size: "XL" })).toEqual({
      colourId: 20,
      size: null,
    });
  });
  it("copes with a Product that has no Variants", () => {
    expect(initialSelection([], { colour: 1, size: "M" })).toEqual({ colourId: null, size: null });
  });
});
