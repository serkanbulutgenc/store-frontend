import { describe, expect, it } from "vitest";
import { productSearchSchema } from "./product-search";

describe("productSearchSchema", () => {
  it("reads the colour and size a Variant link carries", () => {
    expect(productSearchSchema.parse({ colour: "20", size: "Tek Ebat" })).toEqual({
      colour: 20,
      size: "Tek Ebat",
    });
  });

  it("takes a number that the router already parsed", () => {
    expect(productSearchSchema.parse({ colour: 20 }).colour).toBe(20);
  });

  it("treats anything unreadable as not given, never as an error", () => {
    for (const junk of [
      { colour: "abc" },
      { colour: "-3" },
      { colour: "1.5" },
      { colour: "0" },
      { colour: ["1", "2"] },
      { size: "" },
      { size: ["M", "L"] },
    ]) {
      const result = productSearchSchema.safeParse(junk);
      expect(result.success).toBe(true);
      expect(result.data?.colour).toBeUndefined();
      expect(result.data?.size).toBeUndefined();
    }
  });
});
