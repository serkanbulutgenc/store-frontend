import { describe, expect, it } from "vitest";
import {
  addLabel,
  canAddToBasket,
  type OptVariant,
  singleVariant,
  stockLabel,
} from "./product-options";

const v = (
  id: number,
  _colour: number,
  _size: string,
  available: number,
  remaining: number | null = null,
): OptVariant => ({
  id,
  in_stock: available > 0,
  remaining,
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
  it("asks for the first Option still open, by its name", () => {
    expect(addLabel(undefined, { name: "Beden" })).toBe("Beden seçin");
    expect(addLabel(undefined, { name: "Numara" })).toBe("Numara seçin");
  });
  it("says Tükendi for a sold-out Variant", () => {
    expect(addLabel(v(1, 10, "S", 0))).toBe("Tükendi");
    expect(addLabel(undefined, { name: "Beden" }, true)).toBe("Tükendi");
  });
  it("offers to add an in-stock Variant", () => {
    expect(addLabel(v(1, 10, "S", 3))).toBe("Sepete ekle");
  });
});
