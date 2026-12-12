import { describe, expect, it } from "vitest";
import { browseSearchSchema, listKey } from "../browse-search";
import { CollectionView } from "./collection-page";
import { ProductGrid } from "./product-card";
import { ProductListing } from "./product-listing";
import { renderInStorefront } from "./render-in-storefront";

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
  image: { alt: `Foto ${n}`, sizes: [{ width: 400, url: `/media/${n}-400.webp` }] },
  colours: [],
});
const cards = Array.from({ length: 10 }, (_, i) => card(i + 1));

/** The `loading` attribute of each card photo, in page order. */
const loadings = (html: string) =>
  [...html.matchAll(/<img[^>]*alt="Foto \d+"[^>]*>/g)].map(
    (m) => /loading="(\w+)"/.exec(m[0])?.[1],
  );
const FIRST_ROW = 4; // the grid's widest row
const firstRowOnly = [
  ...Array(FIRST_ROW).fill("eager"),
  ...Array(cards.length - FIRST_ROW).fill("lazy"),
];

describe("first row of product cards", () => {
  it("loads the first row at once and leaves the rest lazy", () => {
    expect(loadings(renderInStorefront(<ProductGrid products={cards} eagerCount={4} />))).toEqual(
      firstRowOnly,
    );
  });
  it("stays lazy everywhere when a grid does not ask (carousels, favourites)", () => {
    expect(loadings(renderInStorefront(<ProductGrid products={cards} />))).toEqual(
      Array(cards.length).fill("lazy"),
    );
  });
  it("is what a listing page does", () => {
    const search = browseSearchSchema.parse({ q: "x" });
    const page = {
      items: cards,
      total: cards.length,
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
    const out = renderInStorefront(
      <ProductListing
        search={search}
        categories={[]}
        seed={{ key: listKey(search, undefined), from: 1, pages: [page] }}
        onSearchChange={() => {}}
      />,
    );
    expect(loadings(out)).toEqual(firstRowOnly);
  });
  it("is what a Collection page does", () => {
    const collection = {
      name: "K",
      slug: "k",
      description: "",
      image: null,
      items: cards,
    } as never;
    expect(loadings(renderInStorefront(<CollectionView collection={collection} />))).toEqual(
      firstRowOnly,
    );
  });
});
