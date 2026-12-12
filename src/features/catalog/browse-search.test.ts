import { describe, expect, it } from "vitest";
import {
  browseSearchSchema,
  effectiveSort,
  loaderSearch,
  locationPage,
  MAX_PAGE_PARAM,
  pageRange,
  pastLastPage,
  runStart,
  ssrPageNumbers,
  toggleValue,
  toListQuery,
  withFilters,
} from "./browse-search";

describe("browseSearchSchema", () => {
  it("leaves an empty URL empty so the address stays clean", () => {
    expect(browseSearchSchema.parse({})).toEqual({});
  });

  it("keeps valid filters", () => {
    expect(
      browseSearchSchema.parse({
        q: "elbise",
        option_value: [1, 2],
        brand: [3],
        price_min: 100,
        price_max: 500,
        in_stock: false,
        sort: "price_asc",
        page: 2,
      }),
    ).toMatchObject({
      q: "elbise",
      option_value: [1, 2],
      in_stock: false,
      sort: "price_asc",
      page: 2,
    });
  });

  it("turns a numeric ?q= (the URL parser yields a number) into a string", () => {
    expect(browseSearchSchema.parse({ q: 123 })).toEqual({ q: "123" });
  });

  it("drops garbage instead of throwing", () => {
    expect(
      browseSearchSchema.parse({
        option_value: "x",
        sort: "cheapest",
        page: -3,
        price_min: "abc",
        in_stock: "maybe",
      }),
    ).toEqual({});
  });

  it("wraps a single value into an array", () => {
    expect(browseSearchSchema.parse({ brand: 3, option_value: 4 })).toEqual({
      brand: [3],
      option_value: [4],
    });
  });
});

describe("effectiveSort", () => {
  it("defaults to relevance when searching and newest otherwise", () => {
    expect(effectiveSort({ q: "elbise" })).toBe("relevance");
    expect(effectiveSort({})).toBe("newest");
  });
  it("honours an explicit sort", () => {
    expect(effectiveSort({ q: "x", sort: "price_desc" })).toBe("price_desc");
  });
  it("never offers relevance without a search term", () => {
    expect(effectiveSort({ sort: "relevance" })).toBe("newest");
  });
});

describe("toListQuery", () => {
  it("sends in_stock=true by default and the category slug", () => {
    expect(toListQuery({}, { category: "elbise", page: 1 })).toEqual({
      category: "elbise",
      in_stock: true,
      sort: "newest",
      page: 1,
    });
  });

  it("passes filters through and omits empty ones", () => {
    expect(
      toListQuery(
        { q: "a", option_value: [1], price_min: 10, in_stock: false, sort: "price_asc" },
        { page: 3 },
      ),
    ).toEqual({
      q: "a",
      option_value: [1],
      price_min: 10,
      in_stock: false,
      sort: "price_asc",
      page: 3,
    });
  });
});

describe("page numbers", () => {
  it("lists the pages from the run start to the page in the URL", () => {
    expect(pageRange(1, 1)).toEqual([1]);
    expect(pageRange(2, 4)).toEqual([2, 3, 4]);
  });
  it("bounds a hand-typed page so a URL cannot ask for millions of pages", () => {
    expect(pageRange(1, 10 ** 9)).toHaveLength(MAX_PAGE_PARAM);
    expect(browseSearchSchema.parse({ page: MAX_PAGE_PARAM + 1 }).page).toBeUndefined();
  });
  it("preloads only the page in the URL on the server", () => {
    expect(ssrPageNumbers(30)).toEqual([30]);
    expect(ssrPageNumbers(undefined)).toEqual([1]);
  });
});

describe("loader keys", () => {
  // The key goes to the browser with the server's loader data: if the browser computed another
  // one for `?page=2`, it would run the loader again with no seed (React error 418).
  it("leaves the page out, so the server and the browser agree on any page", () => {
    expect(loaderSearch(browseSearchSchema.parse({ page: 2, sort: "price_asc" }))).toEqual(
      loaderSearch(browseSearchSchema.parse({ sort: "price_asc" })),
    );
  });
  it("reads the page from the location's raw search", () => {
    expect(locationPage({ page: 3 })).toBe(3);
    expect(locationPage({ page: "junk" })).toBeUndefined();
    expect(locationPage(undefined)).toBeUndefined();
  });
});

describe("pastLastPage", () => {
  const size = 24;
  it("is true for a page after the last one", () => {
    expect(pastLastPage({ page: 6, total: 100, page_size: size })).toBe(true);
    expect(pastLastPage({ page: 2, total: 24, page_size: size })).toBe(true);
  });
  it("is false for the last page, even a partly filled one", () => {
    expect(pastLastPage({ page: 5, total: 100, page_size: size })).toBe(false);
    expect(pastLastPage({ page: 2, total: 25, page_size: size })).toBe(false);
  });
  it("never rejects page 1, so an empty listing stays a 200", () => {
    expect(pastLastPage({ page: 1, total: 0, page_size: size })).toBe(false);
  });
});

describe("runStart", () => {
  it("starts a run at the page it is first opened on", () => {
    expect(runStart(new Map(), "k", 3)).toBe(3);
  });
  it("keeps the start while scrolling extends the run, so Back finds the list again", () => {
    const runs = new Map<string, number>();
    runStart(runs, "k", 1);
    expect(runStart(runs, "k", 4)).toBe(1);
  });
  it("starts again for another filter set", () => {
    const runs = new Map<string, number>();
    runStart(runs, "a", 1);
    expect(runStart(runs, "b", 4)).toBe(4);
  });
  it("starts again when the page is before the run, as the previous link does", () => {
    const runs = new Map<string, number>();
    runStart(runs, "k", 3);
    expect(runStart(runs, "k", 2)).toBe(2);
    expect(runStart(runs, "k", 3)).toBe(2);
  });
});

describe("withFilters", () => {
  it("resets the page when a filter changes", () => {
    expect(withFilters({ page: 4, q: "a" }, { brand: [3] })).toEqual({ q: "a", brand: [3] });
  });
  it("removes a filter set to undefined or an empty list", () => {
    expect(
      withFilters({ option_value: [1], brand: [3] }, { option_value: [], brand: undefined }),
    ).toEqual({});
  });
  it("omits in_stock when it is back to the default", () => {
    expect(withFilters({ in_stock: false }, { in_stock: true })).toEqual({});
    expect(withFilters({}, { in_stock: false })).toEqual({ in_stock: false });
  });
});

describe("toggleValue", () => {
  it("adds and removes", () => {
    expect(toggleValue([1], 2)).toEqual([1, 2]);
    expect(toggleValue([1, 2], 1)).toEqual([2]);
    expect(toggleValue(undefined, "M")).toEqual(["M"]);
  });
});
