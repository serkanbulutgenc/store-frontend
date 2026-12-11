import { describe, expect, it } from "vitest";
import { browseSearchSchema, listKey } from "../browse-search";
import { ProductListing } from "./product-listing";
import { renderInStorefront } from "./render-in-storefront";

const search = browseSearchSchema.parse({ q: "yok" });
const nothing = {
  items: [],
  total: 0,
  page: 1,
  page_size: 24,
  facets: {
    colours: [],
    sizes: [],
    brands: [],
    attributes: [],
    variant_options: [],
    price: { min: null, max: null },
  },
};

const card = (n: number) => ({
  id: n,
  slug: `urun-${n}`,
  title: `Urun ${n}`,
  price: "100.00",
  old_price: null,
  shelf_price: null,
  campaign_percentage: null,
  rating_average: null,
  rating_count: 0,
  sold_out: false,
  image: null,
  colours: [],
});
/** A listing of 100 Products, 24 a page: five pages. */
const pageOf = (page: number) => ({
  ...nothing,
  total: 100,
  page,
  items: [card(page * 100)],
});
const showing = (page: number) => {
  const s = browseSearchSchema.parse({ page });
  return renderInStorefront(
    <ProductListing
      search={s}
      category="elbise"
      categories={[]}
      seed={{ key: listKey(s, "elbise"), from: page, pages: [pageOf(page)] }}
      onSearchChange={() => {}}
    />,
  );
};
const anchor = (out: string, rel: string) =>
  out.match(new RegExp(`<a [^>]*rel="${rel}"[^>]*>`))?.[0] ?? null;

describe("ProductListing opened on a page number", () => {
  it("shows that page alone, not the pages before it", () => {
    const out = showing(3);
    expect(out).toContain("Urun 300");
    expect(out).not.toContain("Urun 100");
    expect(out).not.toContain("Urun 200");
  });
  it("links to the previous and the next page", () => {
    const out = showing(3);
    expect(anchor(out, "prev")).toMatch(/href="[^"]*page=2/);
    expect(anchor(out, "next")).toMatch(/href="[^"]*page=4/);
  });
  it("has no previous link on page 1 and no next link on the last page", () => {
    expect(anchor(showing(1), "prev")).toBeNull();
    expect(anchor(showing(5), "next")).toBeNull();
  });
  it("links page 2 back to the plain address, without ?page=1", () => {
    const prev = anchor(showing(2), "prev");
    expect(prev).not.toBeNull();
    expect(prev).not.toMatch(/page=/);
  });
});

describe("ProductListing", () => {
  it("points a Shopper who found nothing to the contact page", () => {
    const out = renderInStorefront(
      <ProductListing
        search={search}
        categories={[]}
        seed={{ key: listKey(search, undefined), from: 1, pages: [nothing] }}
        onSearchChange={() => {}}
      />,
    );
    expect(out).toMatch(/<a href="\/iletisim"[^>]*>bize ulaşın<\/a>/);
  });
});
