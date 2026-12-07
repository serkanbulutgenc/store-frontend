import { describe, expect, it } from "vitest";
import {
  breadcrumbJsonLd,
  categoryTrail,
  collectionHead,
  isIndexableListing,
  jsonLdScript,
  listingCanonical,
  metaDescription,
  organizationJsonLd,
  productHead,
  productJsonLd,
} from "./seo";

const ORIGIN = "https://aura.example";

const product = {
  id: 1,
  slug: "pamuklu-tisort",
  title: "Pamuklu Tişört",
  description: "Yumuşak pamuk.",
  price: "349.90",
  old_price: null,
  sold_out: false,
  brand: { id: 2, name: "Aura" },
  breadcrumbs: [{ name: "Giyim", slug: "giyim" }],
  image: { alt: "Ön", sizes: [{ url: "/media/a-400.webp", width: 400 }] },
  photos: [
    {
      id: 1,
      alt: "Ön",
      colour_id: null,
      is_primary: true,
      sizes: [
        { url: "/media/p-400.webp", width: 400 },
        { url: "/media/p-1200.webp", width: 1200 },
      ],
    },
  ],
  feed_group_id: "p1",
  variants: [
    {
      sku: "TS-1",
      gtin: "4006381333931",
      colour: { id: 5, name: "Kırmızı" },
      size: "M",
      path: "/urun/pamuklu-tisort?colour=5&size=M",
      price: "279.92",
      in_stock: true,
    },
    {
      sku: "TS-2",
      gtin: null,
      colour: { id: 6, name: "Mavi" },
      size: "Tek Ebat",
      path: "/urun/pamuklu-tisort?colour=6&size=Tek%20Ebat",
      price: "349.90",
      in_stock: false,
    },
  ],
} as never;

describe("metaDescription", () => {
  it("uses the first 155 characters of the description", () => {
    const d = metaDescription("a".repeat(300), "fallback");
    expect(d).toHaveLength(155);
  });
  it("collapses whitespace and falls back to the template when empty", () => {
    expect(metaDescription("bir\n\n  iki", "x")).toBe("bir iki");
    expect(metaDescription("  ", "şablon")).toBe("şablon");
  });
});

describe("productJsonLd", () => {
  const group = () => productJsonLd(product, ORIGIN);
  const variants = () => group().hasVariant as Record<string, unknown>[];
  const offerUrl = (v: Record<string, unknown> | undefined) =>
    (v?.offers as { url: string } | undefined)?.url;

  it("is one ProductGroup, grouped as the feed groups it, with its Variants", () => {
    const ld = group();
    expect(ld["@type"]).toBe("ProductGroup");
    expect(ld.name).toBe("Pamuklu Tişört");
    expect(ld.productGroupID).toBe("p1");
    expect(ld.variesBy).toEqual(["https://schema.org/color", "https://schema.org/size"]);
    expect(ld.brand).toEqual({ "@type": "Brand", name: "Aura" });
    expect(ld.image).toEqual([`${ORIGIN}/media/p-1200.webp`]);
    expect(ld).not.toHaveProperty("offers");
    expect(variants()).toHaveLength(2);
  });

  it("gives each Variant its own SKU, link, colour and size", () => {
    const [first, second] = variants();
    expect(first).toMatchObject({
      "@type": "Product",
      name: "Pamuklu Tişört - Kırmızı, M",
      sku: "TS-1",
      color: "Kırmızı",
      size: "M",
    });
    expect(offerUrl(first)).toBe(`${ORIGIN}/urun/pamuklu-tisort?colour=5&size=M`);
    expect(second).toMatchObject({ sku: "TS-2", color: "Mavi", size: "Tek Ebat" });
    expect(offerUrl(second)).toBe(`${ORIGIN}/urun/pamuklu-tisort?colour=6&size=Tek%20Ebat`);
  });

  it("gives each Variant its own price and availability, new condition, in TRY", () => {
    const [first, second] = variants();
    expect(first?.offers).toMatchObject({
      "@type": "Offer",
      price: "279.92",
      priceCurrency: "TRY",
      availability: "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
    });
    expect(second?.offers).toMatchObject({
      price: "349.90",
      availability: "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
    });
  });

  it("sends a GTIN only for a Variant that has one", () => {
    const [first, second] = variants();
    expect(first?.gtin).toBe("4006381333931");
    expect(second).not.toHaveProperty("gtin");
  });

  it("leaves out valid-until and strikethrough prices, which are not verified", () => {
    const text = JSON.stringify(group());
    expect(text).not.toContain("priceValidUntil");
    expect(text).not.toContain("priceSpecification");
  });

  it("shows a Variant its colour's photos, or the shared ones, or all", () => {
    const photo = (id: number, colour_id: number | null) => ({
      id,
      alt: "",
      colour_id,
      is_primary: id === 1,
      sizes: [{ url: `/media/${id}.webp`, width: 1200 }],
    });
    const ld = productJsonLd(
      { ...(product as object), photos: [photo(1, null), photo(2, 5), photo(3, 9)] } as never,
      ORIGIN,
    );
    const [red, blue] = ld.hasVariant as { image: string[] }[];
    expect(red?.image).toEqual([`${ORIGIN}/media/2.webp`, `${ORIGIN}/media/1.webp`]);
    expect(blue?.image).toEqual([`${ORIGIN}/media/1.webp`]);
    const onlyOther = productJsonLd(
      { ...(product as object), photos: [photo(3, 9)] } as never,
      ORIGIN,
    );
    expect((onlyOther.hasVariant as { image: string[] }[])[0]?.image).toEqual([
      `${ORIGIN}/media/3.webp`,
    ]);
  });

  it("omits absent optional fields", () => {
    const ld = productJsonLd(
      { ...(product as object), brand: null, photos: [], image: null } as never,
      ORIGIN,
    );
    expect(ld).not.toHaveProperty("brand");
    expect(ld).not.toHaveProperty("image");
    expect(ld.hasVariant as unknown[]).toHaveLength(2);
    expect((ld.hasVariant as Record<string, unknown>[])[0]).not.toHaveProperty("image");
  });
});

describe("productHead structured data", () => {
  it("puts the ProductGroup in the head, escaped, with the bare URL as canonical", () => {
    const tricky = { ...(product as object), title: "</script>Tişört" } as never;
    const head = productHead(tricky, ORIGIN);
    const [productScript] = head.scripts;
    expect(productScript?.type).toBe("application/ld+json");
    expect(productScript?.children).not.toContain("</script>");
    const ld = JSON.parse(productScript?.children ?? "{}");
    expect(ld["@type"]).toBe("ProductGroup");
    expect(ld.name).toBe("</script>Tişört");
    expect(ld.hasVariant).toHaveLength(2);
    expect(head.links).toEqual([{ rel: "canonical", href: `${ORIGIN}/urun/pamuklu-tisort` }]);
  });
});

describe("breadcrumbs", () => {
  it("numbers positions from 1 with absolute URLs, ending on the page itself", () => {
    const ld = breadcrumbJsonLd(
      [
        { name: "Giyim", path: "/kategori/giyim" },
        { name: "Tişört", path: "/urun/t" },
      ],
      ORIGIN,
    );
    expect(ld.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Giyim", item: `${ORIGIN}/kategori/giyim` },
      { "@type": "ListItem", position: 2, name: "Tişört", item: `${ORIGIN}/urun/t` },
    ]);
  });
  it("finds a category's trail in the tree", () => {
    const tree = [
      { name: "Giyim", slug: "giyim", children: [{ name: "Tişört", slug: "tisort" }] },
      { name: "Ev", slug: "ev", children: [] },
    ] as never;
    expect(categoryTrail(tree, "tisort").map((c) => c.slug)).toEqual(["giyim", "tisort"]);
    expect(categoryTrail(tree, "ev").map((c) => c.slug)).toEqual(["ev"]);
    expect(categoryTrail(tree, "yok")).toEqual([]);
  });
});

describe("organizationJsonLd", () => {
  it("uses the store name and origin", () => {
    expect(organizationJsonLd("Auraa Giyim", ORIGIN)).toMatchObject({
      "@type": "Organization",
      name: "Auraa Giyim",
      url: ORIGIN,
    });
  });
});

describe("listing indexing", () => {
  it("indexes the plain category and paged views", () => {
    expect(isIndexableListing({}, "category")).toBe(true);
    expect(isIndexableListing({ page: 3 }, "category")).toBe(true);
  });
  it("noindexes filtered, sorted and search views", () => {
    for (const s of [
      { colour: [1] },
      { size: ["M"] },
      { brand: [1] },
      { price_min: 5 },
      { price_max: 5 },
      { in_stock: false },
      { sort: "price_asc" as const },
      { q: "x" },
    ])
      expect(isIndexableListing(s, "category")).toBe(false);
    expect(isIndexableListing({}, "search")).toBe(false);
  });
  it("canonicalises to the unfiltered URL plus the page", () => {
    expect(listingCanonical("/kategori/giyim", { colour: [1], page: 1 }, ORIGIN)).toBe(
      `${ORIGIN}/kategori/giyim`,
    );
    expect(listingCanonical("/kategori/giyim", { sort: "newest", page: 2 }, ORIGIN)).toBe(
      `${ORIGIN}/kategori/giyim?page=2`,
    );
  });
});

describe("jsonLdScript", () => {
  it("escapes markup so a title cannot close the script tag", () => {
    const s = jsonLdScript({ name: "</script><b>" });
    expect(s.type).toBe("application/ld+json");
    expect(s.children).not.toContain("<");
    expect(JSON.parse(s.children)).toEqual({ name: "</script><b>" });
  });
});

import { listingHead } from "./seo";

describe("listingHead canonical", () => {
  it("has no canonical on noindex views", () => {
    const h = listingHead({
      title: "T",
      path: "/kategori/g",
      search: { colour: [1] },
      kind: "category",
      origin: ORIGIN,
    });
    expect(h.links).toEqual([]);
    expect(h.meta).toContainEqual({ name: "robots", content: "noindex, follow" });
  });
  it("self-canonicalises indexable views", () => {
    const h = listingHead({
      title: "T",
      path: "/kategori/g",
      search: { page: 2 },
      kind: "category",
      origin: ORIGIN,
    });
    expect(h.links).toEqual([{ rel: "canonical", href: `${ORIGIN}/kategori/g?page=2` }]);
  });
  it("uses the Category's SEO fields and falls back when they are empty", () => {
    const base = {
      title: "Elbise",
      path: "/kategori/e",
      search: {},
      kind: "category" as const,
      origin: ORIGIN,
    };
    const own = listingHead({ ...base, seoTitle: "Yazlık elbiseler", seoDescription: "Özet" });
    expect(own.meta).toContainEqual({ name: "description", content: "Özet" });
    expect(JSON.stringify(own.meta)).toContain("Yazlık elbiseler |");
    const plain = listingHead({ ...base, seoTitle: " ", seoDescription: "" });
    expect(JSON.stringify(plain.meta)).toContain("Elbise |");
    expect(JSON.stringify(plain.meta)).toContain("ürünlerini inceleyin");
  });
});

describe("a Markdown product description in SEO", () => {
  const marked = {
    ...(product as object),
    description:
      "**Pamuklu** kumaş\n\n| Beden | Göğüs |\n| --- | --- |\n| S | 90 |\n\n![Ön](/media/description/a.jpg)",
  } as never;

  it("reaches meta, Open Graph and JSON-LD as plain text", () => {
    const plain = "Pamuklu kumaş Beden Göğüs S 90";
    const head = productHead(marked, ORIGIN);
    const content = (key: string) =>
      head.meta.find((m) => m.name === key || m.property === key)?.content;

    expect(content("description")).toBe(plain);
    expect(content("og:description")).toBe(plain);
    expect(productJsonLd(marked, ORIGIN).description).toBe(plain);
  });
});

describe("collectionHead", () => {
  const collection = {
    name: "Editörün seçimi",
    slug: "editorun-secimi",
    description: "Yeni sezon",
  };

  it("is indexable with its own canonical and the description as meta", () => {
    const head = collectionHead(collection, ORIGIN);
    expect(head.links).toEqual([
      { rel: "canonical", href: "https://aura.example/collections/editorun-secimi" },
    ]);
    expect(head.meta).toContainEqual({ title: "Editörün seçimi | Auraa Giyim" });
    expect(head.meta).toContainEqual({ name: "description", content: "Yeni sezon" });
    expect(head.meta.some((m) => m.name === "robots")).toBe(false);
  });

  it("falls back to a generated description when there is none", () => {
    const head = collectionHead({ ...collection, description: "" }, ORIGIN);
    const description = head.meta.find((m) => m.name === "description");
    expect(description?.content).toContain("Editörün seçimi");
  });

  it("uses the cover image as the social image, the largest size, made absolute", () => {
    const head = collectionHead(
      {
        ...collection,
        image: {
          sizes: [
            { url: "/media/c-400.webp", width: 400 },
            { url: "/media/c-1600.webp", width: 1600 },
          ],
        },
      },
      ORIGIN,
    );
    expect(head.meta).toContainEqual({
      property: "og:image",
      content: "https://aura.example/media/c-1600.webp",
    });
    expect(head.meta).toContainEqual({ name: "twitter:card", content: "summary_large_image" });
  });

  it("has no social image without a cover image", () => {
    const head = collectionHead({ ...collection, image: null }, ORIGIN);
    expect(head.meta.some((m) => m.property === "og:image")).toBe(false);
  });
});
