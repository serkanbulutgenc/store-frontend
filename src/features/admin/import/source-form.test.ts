import { describe, expect, it } from "vitest";
import {
  choicesFor,
  emptyForm,
  hostOf,
  itemCandidates,
  missingRequired,
  type SourceForm,
  sampleText,
  scheduleLabel,
  toBody,
  toForm,
  variantCandidates,
} from "./source-form";

const STORE_FIELDS = [
  { key: "product_code", label: "Ürün kodu", level: "product", required_for: ["nested"] },
  { key: "title", label: "Ürün adı", level: "product", required_for: ["nested", "flat"] },
  { key: "brand", label: "Marka", level: "product", required_for: [] },
  { key: "colour", label: "Renk", level: "variant", required_for: ["nested", "flat"] },
  { key: "barcode", label: "Barkod", level: "variant", required_for: [] },
].map((f) => ({ ...f, multiple: false }));

const nested: SourceForm = {
  name: "  Tedarikçi A ",
  shape: "nested",
  item_path: "/catalog/products/product",
  variant_path: "/catalog/products/product/variants/variant",
  group_field: "stale",
  mapping: { product_code: "@id", title: "title", brand: "  ", colour: "colour" },
  stock_mode: "theirs",
  price_markup: "",
  price_round: 1,
  default_product_class: null,
  overwrite: ["cost_price", "stock"],
  url: "",
  fetch_every_minutes: null,
};

describe("toBody", () => {
  it("sends a nested source without a grouping field and drops blank mappings", () => {
    expect(toBody(nested)).toEqual({
      name: "Tedarikçi A",
      shape: "nested",
      item_path: "/catalog/products/product",
      variant_path: "/catalog/products/product/variants/variant",
      group_field: "",
      mapping: { product_code: "@id", title: "title", colour: "colour" },
      stock_mode: "theirs",
      price_markup: null,
      price_round: 1,
      default_product_class: null,
      overwrite: ["cost_price", "stock"],
      url: "",
      fetch_every_minutes: null,
    });
  });

  it("sends the address trimmed, and an empty one when there is none", () => {
    expect(toBody({ ...nested, url: "  https://sup.example/f.xml?token=abc " }).url).toBe(
      "https://sup.example/f.xml?token=abc",
    );
    expect(toBody({ ...nested, url: "  " }).url).toBe("");
  });

  it("sends the rules: a markup with a comma becomes a decimal, blank means none", () => {
    const rules = toBody({
      ...nested,
      stock_mode: "mine",
      price_markup: " 1,35 ",
      price_round: 5,
      default_product_class: 4,
    });
    expect(rules).toMatchObject({
      stock_mode: "mine",
      price_markup: "1.35",
      price_round: 5,
      default_product_class: 4,
    });
  });

  it("sends a flat source without a variant element", () => {
    const body = toBody({ ...nested, shape: "flat", group_field: "model" });
    expect(body.variant_path).toBe("");
    expect(body.group_field).toBe("model");
  });
});

describe("hostOf", () => {
  it("keeps only the host: the rest of an address may carry a token", () => {
    expect(hostOf("https://user:pw@sup.example:443/a/b.xml?token=abc#x")).toBe("sup.example");
    expect(hostOf("")).toBe("");
    expect(hostOf("not a url")).toBe("");
  });
});

describe("toForm", () => {
  it("reads a saved source back into the form", () => {
    const saved = { id: 3, updated_at: "x", ...toBody(nested) };
    expect(toForm(saved as never)).toEqual({
      ...nested,
      name: "Tedarikçi A",
      group_field: "",
      mapping: { product_code: "@id", title: "title", colour: "colour" },
    });
  });
  it("starts empty and nested", () => {
    expect(emptyForm()).toMatchObject({ name: "", shape: "nested", mapping: {} });
  });
});

describe("missingRequired", () => {
  it("lists what a nested source still needs, by its Turkish name", () => {
    const form = { ...nested, mapping: { title: "title" } };
    expect(missingRequired(form, STORE_FIELDS)).toEqual(["Ürün kodu", "Renk"]);
  });

  it("does not ask a flat source for a product code, but for the grouping field", () => {
    const form: SourceForm = {
      ...nested,
      shape: "flat",
      variant_path: "",
      group_field: "",
      mapping: { title: "name", colour: "colour" },
    };
    expect(missingRequired(form, STORE_FIELDS)).toEqual(["Ürünleri bağlayan alan"]);
  });

  it("needs a name, a product element and (nested) a variant element", () => {
    const form = { ...nested, name: " ", item_path: "", variant_path: "" };
    expect(missingRequired(form, STORE_FIELDS)).toEqual([
      "Kaynak adı",
      "Ürün öğesi",
      "Varyant öğesi",
    ]);
  });

  it("is empty when everything required is mapped", () => {
    expect(missingRequired({ ...nested, mapping: { ...nested.mapping } }, STORE_FIELDS)).toEqual(
      [],
    );
  });
});

const inspection = {
  elements: [
    { path: "/catalog/products/product", count: 2 },
    { path: "/catalog/products/product/variants/variant", count: 3 },
    { path: "/catalog/other", count: 1 },
  ],
  item_count: 2,
  fields: [{ path: "title", samples: ["Elbise", "Gömlek"], repeated: false }],
  variant_count: 3,
  variant_fields: [{ path: "@sku", samples: ["A-1"], repeated: false }],
} as never;

describe("choicesFor", () => {
  it("offers the product's fields for product fields and the variant's for variant fields", () => {
    expect(choicesFor("product", "nested", inspection, "").map((c) => c.path)).toEqual(["title"]);
    expect(choicesFor("variant", "nested", inspection, "").map((c) => c.path)).toEqual(["@sku"]);
  });

  it("offers a flat row's fields for both", () => {
    expect(choicesFor("variant", "flat", inspection, "").map((c) => c.path)).toEqual(["title"]);
  });

  it("keeps the saved path when the file does not have it, or there is no file yet", () => {
    const saved = choicesFor("product", "nested", inspection, "old/path");
    expect(saved.map((c) => c.path)).toEqual(["title", "old/path"]);
    expect(saved[1]?.samples).toEqual([]);
    expect(choicesFor("product", "nested", null, "old/path").map((c) => c.path)).toEqual([
      "old/path",
    ]);
    expect(choicesFor("product", "nested", null, "")).toEqual([]);
  });
});

describe("elements", () => {
  it("offers product elements and, inside the chosen one, variant elements", () => {
    const elements = (inspection as { elements: { path: string; count: number }[] }).elements;
    expect(itemCandidates(elements)).toHaveLength(3);
    expect(variantCandidates(elements, "/catalog/products/product").map((e) => e.path)).toEqual([
      "/catalog/products/product/variants/variant",
    ]);
    expect(variantCandidates(elements, "")).toEqual([]);
  });
});

describe("sampleText", () => {
  it("joins the samples", () => {
    expect(sampleText(["a", "b"])).toBe("a · b");
    expect(sampleText([])).toBe("");
  });
});

describe("the fetch period in the body", () => {
  const FEED = "https://sup.example/f.xml";

  it("is sent in minutes with an address", () => {
    expect(toBody({ ...nested, url: FEED, fetch_every_minutes: 15 }).fetch_every_minutes).toBe(15);
  });

  it("is off when the slider is at the start", () => {
    const body = toBody({ ...nested, url: FEED, fetch_every_minutes: null });
    expect(body.fetch_every_minutes).toBeNull();
  });

  it("is off without an address, whatever was chosen", () => {
    expect(toBody({ ...nested, url: " ", fetch_every_minutes: 60 }).fetch_every_minutes).toBeNull();
  });
});

describe("the fetch period in words", () => {
  it.each([
    [null, "Kapalı"],
    [5, "5 dakikada bir"],
    [45, "45 dakikada bir"],
    [60, "Saatte bir"],
    [360, "6 saatte bir"],
    [2880, "48 saatte bir"],
  ])("%s reads %s", (minutes, words) => {
    expect(scheduleLabel(minutes)).toBe(words);
  });
});
