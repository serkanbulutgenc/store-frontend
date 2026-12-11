// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { browseSearchSchema, listKey } from "../browse-search";
import { ProductListing } from "./product-listing";
import { renderInStorefront } from "./render-in-storefront";

const facets = {
  colours: [],
  sizes: [],
  brands: [],
  attributes: [],
  variant_options: [],
  price: { min: null, max: null },
};
const pageOf = (page: number) => ({
  items: [
    {
      id: page,
      slug: `urun-${page}`,
      title: `Urun ${page}00`,
      price: "100.00",
      old_price: null,
      shelf_price: null,
      campaign_percentage: null,
      rating_average: null,
      rating_count: 0,
      sold_out: false,
      image: null,
      colours: [],
    },
  ],
  total: 100,
  page,
  page_size: 24,
  facets,
});

/** The browser: the list started on one page and scrolling grew it, as when Back finds it again. */
const show = (page: number, from: number, q = "run") => {
  const search = browseSearchSchema.parse({ page, q });
  const pages = Array.from({ length: page - from + 1 }, (_, i) => pageOf(from + i));
  return renderInStorefront(
    <ProductListing
      search={search}
      categories={[]}
      seed={{ key: listKey(search, undefined), from, pages }}
      onSearchChange={() => {}}
    />,
  );
};

describe("ProductListing in the browser", () => {
  it("grows from the page it was opened on, not from page 1", () => {
    const perCard = show(5, 5, "one card").match(/Urun 500/g)?.length;
    show(2, 2);
    const out = show(3, 2);
    expect(out.match(/Urun 200/g)).toHaveLength(perCard ?? -1);
    expect(out.match(/Urun 300/g)).toHaveLength(perCard ?? -1);
    expect(out).not.toContain("Urun 100");
  });
});
