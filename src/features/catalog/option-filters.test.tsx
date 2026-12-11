import { describe, expect, it } from "vitest";
import { browseSearchSchema, toggleOptionValue, toListQuery, withFilters } from "./browse-search";
import { FilterPanel } from "./components/filter-panel";
import { renderInStorefront } from "./components/render-in-storefront";
import type { Facets } from "./queries";
import { isIndexableListing } from "./seo";

const facets = (variant_options: Facets["variant_options"]): Facets => ({
  colours: [{ id: 9, name: "Eski", hex_code: "#111111", count: 1 }],
  sizes: [{ size: "OLD", count: 1 }],
  brands: [],
  attributes: [],
  price: { min: null, max: null },
  variant_options,
});

const renk = {
  id: 1,
  name: "Renk",
  meaning: "colour",
  values: [
    { id: 10, name: "Siyah", hex_code: "#000000", count: 2, selected: true },
    { id: 11, name: "Kırmızı", hex_code: "#FF0000", count: 1, selected: false },
  ],
};
const beden = {
  id: 2,
  name: "Beden",
  meaning: "size",
  values: [
    { id: 20, name: "M", hex_code: null, count: 3, selected: false },
    { id: 21, name: "L", hex_code: null, count: 1, selected: true },
  ],
};

describe("Option filters in the URL", () => {
  it("keeps chosen Option values and sends them to the API", () => {
    const search = browseSearchSchema.parse({ option_value: [10, 21] });
    expect(search.option_value).toEqual([10, 21]);
    expect(toListQuery(search, { page: 1 }).option_value).toEqual([10, 21]);
    expect(browseSearchSchema.parse({ option_value: "x" }).option_value).toBeUndefined();
    expect(withFilters(search, { option_value: [] })).toEqual({});
  });

  it("does not collide with the attribute filter", () => {
    const search = browseSearchSchema.parse({ option: [4], option_value: [10] });
    const query = toListQuery(search, { page: 1 });
    expect([query.option, query.option_value]).toEqual([[4], [10]]);
  });

  it("does not index a listing filtered by an Option value", () => {
    expect(isIndexableListing({ option_value: [10] }, "category")).toBe(false);
  });
});

describe("toggleOptionValue", () => {
  it("adds a value to those already chosen", () => {
    expect(toggleOptionValue(facets([renk, beden]), 11)).toEqual({
      option_value: [10, 21, 11],
      colour: undefined,
      size: undefined,
    });
  });
  it("removes a chosen value, and turns old colour and size links into values", () => {
    // `selected` already covers a value chosen by an old `?size=L` link.
    expect(toggleOptionValue(facets([renk, beden]), 21).option_value).toEqual([10]);
  });
});

describe("FilterPanel", () => {
  const render = (options: Facets["variant_options"], search = {}) =>
    renderInStorefront(
      <FilterPanel
        facets={facets(options)}
        search={browseSearchSchema.parse(search)}
        onChange={() => {}}
      />,
    );

  it("shows one group per Option, named by the Option, in the order given", () => {
    const out = render([renk, beden]);
    expect(out.indexOf("Renk")).toBeGreaterThan(-1);
    expect(out.indexOf("Renk")).toBeLessThan(out.indexOf("Beden"));
    expect(out).not.toContain("Eski");
    expect(out).not.toContain("OLD");
  });
  it("draws swatches for a colour Option only", () => {
    const out = render([renk, beden]);
    expect(out).toContain("background-color:#000000");
    expect(out.match(/background-color/g)).toHaveLength(2);
  });
  it("checks the values the API says are chosen", () => {
    const out = render([renk, beden]);
    expect(out.match(/checked=""/g)).toHaveLength(3); // stock toggle, Siyah, L
  });
  it("offers to clear when an Option value is chosen", () => {
    expect(render([renk], { option_value: [10] })).toContain("Filtreleri temizle");
    expect(render([renk])).not.toContain("Filtreleri temizle");
  });
});
