import { describe, expect, it } from "vitest";
import {
  breadcrumbJsonLd,
  categoryTrail,
  collectionHead,
  homeHead,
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
      option_value_id: null,
      is_primary: true,
      sizes: [
        { url: "/media/p-400.webp", width: 400 },
        { url: "/media/p-1200.webp", width: 1200 },
      ],
    },
  ],
  feed_group_id: "p1",
  options: [
    {
      id: 1,
      name: "Renk",
      meaning: "colour",
      changes_photos: true,
      values: [
        { id: 5, name: "Kırmızı", hex_code: "#cc0000", sold_out: false },
        { id: 6, name: "Mavi", hex_code: "#0000cc", sold_out: false },
      ],
    },
    {
      id: 2,
      name: "Beden",
      meaning: "size",
      changes_photos: false,
      values: [
        { id: 7, name: "M", hex_code: null, sold_out: false },
        { id: 8, name: "L", hex_code: null, sold_out: true },
      ],
    },
  ],
  variants: [
    {
      sku: "TS-1",
      gtin: "4006381333931",
      colour: { id: 5, name: "Kırmızı" },
      size: "M",
      option_value_ids: [5, 7],
      path: "/urun/pamuklu-tisort?o1=5&o2=7",
      price: "279.92",
      in_stock: true,
    },
    {
      sku: "TS-2",
      gtin: null,
      colour: { id: 6, name: "Mavi" },
      size: "L",
      option_value_ids: [6, 8],
      path: "/urun/pamuklu-tisort?o1=6&o2=8",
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

  it("names every Option's value in a Variant's name, and varies by the meanings it has", () => {
    const solo = productJsonLd(
      {
        ...(product as object),
        options: [
          {
            id: 3,
            name: "Kumaş",
            meaning: "",
            changes_photos: false,
            values: [{ id: 9, name: "Keten", hex_code: null, sold_out: false }],
          },
        ],
        variants: [
          {
            sku: "K-1",
            gtin: null,
            colour: { id: 5, name: "x" },
            size: "x",
            option_value_ids: [9],
            path: "/urun/k?o3=9",
            price: "1.00",
            in_stock: true,
          },
        ],
      } as never,
      ORIGIN,
    );
    expect(solo.variesBy).toEqual([]);
    expect((solo.hasVariant as { name: string }[])[0]?.name).toBe("Pamuklu Tişört - Keten");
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
    expect(offerUrl(first)).toBe(`${ORIGIN}/urun/pamuklu-tisort?o1=5&o2=7`);
    expect(second).toMatchObject({ sku: "TS-2", color: "Mavi", size: "L" });
    expect(offerUrl(second)).toBe(`${ORIGIN}/urun/pamuklu-tisort?o1=6&o2=8`);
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
      option_value_id: colour_id,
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
  it.each([
    ["third", ["kadin", "giyim"]],
    ["fifth", ["kadin", "giyim", "ust-giyim", "tisort"]],
  ])("runs from the root down to a %s-level Category", (_, above) => {
    const trail = categoryTrail({
      name: "Basic",
      slug: "basic",
      breadcrumbs: above.map((slug) => ({ name: slug, slug })),
    });
    expect(trail.map((c) => c.slug)).toEqual([...above, "basic"]);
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

const seller = {
  name: "Aura Tekstil",
  tax_number: "123",
  address: "Çarşı Cd. 1, Kadıköy",
  email: "destek@aura.example",
  phone: "+90 216 000 00 00",
  return_carrier: "Yurtiçi",
  complaint_contact: "x",
};
type OrgLd = {
  logo: string;
  contactPoint: Record<string, unknown>;
  address: unknown;
  hasMerchantReturnPolicy: unknown;
};
const orgLd = (s = seller, returnsPath: string | null = "/iade-ve-cayma") =>
  organizationJsonLd("Auraa Giyim", ORIGIN, { seller: s, returnsPath }) as unknown as OrgLd;

describe("organizationJsonLd store details", () => {
  it("has the logo as an absolute address", () => {
    expect(orgLd().logo).toBe(`${ORIGIN}/auraa-logo.svg`);
  });
  it("has the contact details from Store settings", () => {
    expect(orgLd().contactPoint).toEqual({
      "@type": "ContactPoint",
      contactType: "customer service",
      telephone: "+90 216 000 00 00",
      email: "destek@aura.example",
    });
    expect(orgLd().address).toEqual({
      "@type": "PostalAddress",
      streetAddress: "Çarşı Cd. 1, Kadıköy",
    });
  });
  it("leaves out a contact detail the Owner has not entered", () => {
    const ld = orgLd({ ...seller, phone: "", address: "" });
    expect(ld.contactPoint).toEqual(expect.not.objectContaining({ telephone: expect.anything() }));
    expect(ld.contactPoint.email).toBe("destek@aura.example");
    expect(ld).not.toHaveProperty("address");
    expect(orgLd({ ...seller, phone: "", email: "" })).not.toHaveProperty("contactPoint");
  });
  it("points the return policy at the Required returns page and writes no period", () => {
    const policy = orgLd().hasMerchantReturnPolicy;
    // Google takes the link alone, or a country with one of its own categories; the shop
    // states none, so only the link is sent.
    expect(policy).toEqual({
      "@type": "MerchantReturnPolicy",
      merchantReturnLink: `${ORIGIN}/iade-ve-cayma`,
    });
  });
  it("has no return policy when the returns page is not known", () => {
    expect(orgLd(seller, null)).not.toHaveProperty("hasMerchantReturnPolicy");
  });
  it("sends no shipping details", () => {
    expect(JSON.stringify(orgLd())).not.toMatch(/shipping/i);
    expect(JSON.stringify(productJsonLd(product, ORIGIN))).not.toMatch(/shipping/i);
  });
});

describe("homeHead store details", () => {
  it("carries the Organization with the details it was given", () => {
    const head = homeHead(ORIGIN, { seller, returnsPath: "/iade-ve-cayma" });
    const ld = JSON.parse(String(head.scripts?.[0]?.children));
    expect(ld.contactPoint.email).toBe("destek@aura.example");
    expect(ld.hasMerchantReturnPolicy.merchantReturnLink).toBe(`${ORIGIN}/iade-ve-cayma`);
  });
  it("still renders when Store settings could not be loaded", () => {
    const ld = JSON.parse(String(homeHead(ORIGIN).scripts?.[0]?.children));
    expect(ld).toMatchObject({ "@type": "Organization", name: "Auraa Giyim" });
    expect(ld).not.toHaveProperty("contactPoint");
  });
});

describe("productJsonLd ratings", () => {
  const rated = (average: number | null, count: number) =>
    productJsonLd(
      { ...(product as object), rating_average: average, rating_count: count } as never,
      ORIGIN,
    );
  it("carries the average and count the product page shows", () => {
    expect(rated(4.5, 12).aggregateRating).toEqual({
      "@type": "AggregateRating",
      ratingValue: 4.5,
      ratingCount: 12,
    });
  });
  it("carries a rating from star-only ratings too", () => {
    expect(rated(5, 1).aggregateRating).toMatchObject({ ratingValue: 5, ratingCount: 1 });
  });
  it("carries none for a Product without ratings", () => {
    expect(rated(null, 0)).not.toHaveProperty("aggregateRating");
    expect(rated(4, 0)).not.toHaveProperty("aggregateRating");
    expect(rated(null, 3)).not.toHaveProperty("aggregateRating");
  });
});
