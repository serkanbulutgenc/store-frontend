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
  facets: { colours: [], sizes: [], brands: [], attributes: [], price: { min: null, max: null } },
};

describe("ProductListing", () => {
  it("points a Shopper who found nothing to the contact page", () => {
    const out = renderInStorefront(
      <ProductListing
        search={search}
        categories={[]}
        seed={{ key: listKey(search, undefined), pages: [nothing] }}
        onSearchChange={() => {}}
      />,
    );
    expect(out).toMatch(/<a href="\/iletisim"[^>]*>bize ulaşın<\/a>/);
  });
});
