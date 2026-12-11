import type { PublicSettings } from "@/features/basket/queries";
import { ratingSummary } from "@/features/reviews/format";
import type { BrowseSearch } from "./browse-search";
import { descriptionExcerpt } from "./description-excerpt";
import type { CategoryPage, ProductDetail } from "./queries";

export const STORE_NAME = "Auraa Giyim";
const DESCRIPTION_LENGTH = 155;

export const absoluteUrl = (origin: string, path: string) => `${origin}${path}`;

/** First 155 characters of the free text, or the template when there is none. */
export function metaDescription(text: string | null | undefined, fallback: string): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  return clean ? clean.slice(0, DESCRIPTION_LENGTH).trimEnd() : fallback;
}

export type Sized = { sizes: { url: string; width: number }[] };

export function largestUrl(image: Sized, origin: string): string | undefined {
  const best = [...image.sizes].sort((a, b) => b.width - a.width)[0];
  if (!best) return undefined;
  return best.url.startsWith("http") ? best.url : absoluteUrl(origin, best.url);
}

type DetailPhoto = ProductDetail["photos"][number];

/** A Variant's photos of the Photo-changing Option's value, else the shared ones (no colour), else all of them. */
function variantImages(photos: DetailPhoto[], valueId: number | null, origin: string): string[] {
  const own = photos.filter((p) => p.option_value_id === valueId || p.option_value_id === null);
  return (own.length ? own : photos)
    .sort((a, b) => Number(a.option_value_id === null) - Number(b.option_value_id === null))
    .map((p) => largestUrl(p, origin))
    .filter((u): u is string => Boolean(u));
}

/** schema.org properties a Variant can vary by, for the Option meanings that have one. */
const SCHEMA_PROPERTY: Record<string, "color" | "size" | "material" | "pattern"> = {
  colour: "color",
  size: "size",
  material: "material",
  pattern: "pattern",
};

/** Each Option of the Variant's class with the Variant's value of it. */
function variantValues(product: ProductDetail, variant: ProductDetail["variants"][number]) {
  return product.options.flatMap((option, i) => {
    const value = option.values.find((x) => x.id === variant.option_value_ids[i]);
    return value ? [{ option, value }] : [];
  });
}

/**
 * schema.org `ProductGroup` (Google's markup for a page with variants): one `Product` per
 * Variant with its own SKU, link, colour, size and `Offer`. Prices are the KDV-inclusive current
 * prices in TRY, so a Campaign shows here as in the Product feed's sale price; the group has the
 * feed's group ID. No valid-until date or strikethrough price is sent (not verified).
 */
export function productJsonLd(product: ProductDetail, origin: string): Record<string, unknown> {
  const images = (product.photos.length ? product.photos : product.image ? [product.image] : [])
    .map((p) => largestUrl(p, origin))
    .filter((u): u is string => Boolean(u));
  const rating = ratingSummary(product);
  return {
    "@context": "https://schema.org",
    "@type": "ProductGroup",
    name: product.title,
    description: metaDescription(descriptionExcerpt(product.description), product.title),
    productGroupID: product.feed_group_id,
    variesBy: [
      ...new Set(
        product.options.flatMap((o) =>
          SCHEMA_PROPERTY[o.meaning] ? [SCHEMA_PROPERTY[o.meaning]] : [],
        ),
      ),
    ].map((property) => `https://schema.org/${property}`),
    ...(images.length ? { image: images } : {}),
    ...(product.brand ? { brand: { "@type": "Brand", name: product.brand.name } } : {}),
    ...(rating
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: rating.average,
            ratingCount: rating.count,
          },
        }
      : {}),
    hasVariant: product.variants.map((v) => {
      const values = variantValues(product, v);
      const photoValue = values.find((x) => x.option.changes_photos)?.value.id ?? null;
      const own = variantImages([...product.photos], photoValue, origin);
      const url = absoluteUrl(origin, v.path);
      return {
        "@type": "Product",
        name: [product.title, values.map((x) => x.value.name).join(", ")]
          .filter(Boolean)
          .join(" - "),
        sku: v.sku,
        ...(v.gtin ? { gtin: v.gtin } : {}),
        ...Object.fromEntries(
          values.flatMap((x) =>
            SCHEMA_PROPERTY[x.option.meaning]
              ? [[SCHEMA_PROPERTY[x.option.meaning], x.value.name]]
              : [],
          ),
        ),
        ...(own.length ? { image: own } : {}),
        offers: {
          "@type": "Offer",
          url,
          price: v.price,
          priceCurrency: "TRY",
          availability: v.in_stock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
          itemCondition: "https://schema.org/NewCondition",
        },
      };
    }),
  };
}

export function breadcrumbJsonLd(
  crumbs: { name: string; path: string }[],
  origin: string,
): { itemListElement: unknown[] } & Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: absoluteUrl(origin, c.path),
    })),
  };
}

/** Root-to-leaf path to a Category, at any depth. The menu tree stops short of the deepest. */
export function categoryTrail(
  category: Pick<CategoryPage, "name" | "slug" | "breadcrumbs">,
): { name: string; slug: string }[] {
  return [...category.breadcrumbs, { name: category.name, slug: category.slug }];
}

/** The shop as an Organization: its contact details are Store settings, its name a constant. */
export function organizationJsonLd(
  name: string,
  origin: string,
  details: { seller?: PublicSettings["seller"]; returnsPath?: string | null } = {},
): Record<string, unknown> {
  const { seller, returnsPath } = details;
  const contact = {
    ...(seller?.phone ? { telephone: seller.phone } : {}),
    ...(seller?.email ? { email: seller.email } : {}),
  };
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name,
    url: origin,
    logo: absoluteUrl(origin, "/auraa-logo.svg"),
    ...(Object.keys(contact).length
      ? { contactPoint: { "@type": "ContactPoint", contactType: "customer service", ...contact } }
      : {}),
    ...(seller?.address
      ? { address: { "@type": "PostalAddress", streetAddress: seller.address } }
      : {}),
    // The return period is the Owner's text on the Required returns page, never written here.
    // Google accepts the link alone; a country would need one of its return categories too.
    ...(returnsPath
      ? {
          hasMerchantReturnPolicy: {
            "@type": "MerchantReturnPolicy",
            merchantReturnLink: absoluteUrl(origin, returnsPath),
          },
        }
      : {}),
  };
}

/** Plain and paged category views are indexable; anything filtered, sorted or searched is not. */
export function isIndexableListing(s: BrowseSearch, kind: "category" | "search"): boolean {
  if (kind === "search") return false;
  return !(
    s.q ||
    s.colour?.length ||
    s.size?.length ||
    s.brand?.length ||
    s.option?.length ||
    s.option_value?.length ||
    s.price_min !== undefined ||
    s.price_max !== undefined ||
    s.in_stock !== undefined ||
    s.on_sale !== undefined ||
    s.sort !== undefined
  );
}

/** The unfiltered URL plus the page number. */
export function listingCanonical(path: string, s: BrowseSearch, origin: string): string {
  const page = s.page && s.page > 1 ? `?page=${s.page}` : "";
  return `${absoluteUrl(origin, path)}${page}`;
}

/** A `<script type="application/ld+json">` descriptor; `<` is escaped so text cannot end the tag. */
export function jsonLdScript(data: unknown): { type: string; children: string } {
  return {
    type: "application/ld+json",
    children: JSON.stringify(data).replace(/</g, "\\u003c"),
  };
}

type Meta = Record<string, string>;

export function openGraph(o: {
  title: string;
  description: string;
  url: string;
  image?: string;
  type: string;
}): Meta[] {
  return [
    { property: "og:type", content: o.type },
    { property: "og:site_name", content: STORE_NAME },
    { property: "og:locale", content: "tr_TR" },
    { property: "og:title", content: o.title },
    { property: "og:description", content: o.description },
    { property: "og:url", content: o.url },
    { name: "twitter:card", content: o.image ? "summary_large_image" : "summary" },
    { name: "twitter:title", content: o.title },
    { name: "twitter:description", content: o.description },
    ...(o.image
      ? [
          { property: "og:image", content: o.image },
          { name: "twitter:image", content: o.image },
        ]
      : []),
  ];
}

export type HeadResult = {
  meta: Meta[];
  links: { rel: string; href: string }[];
  scripts: { type: string; children: string }[];
};

export function productHead(product: ProductDetail, origin: string): HeadResult {
  const title = `${product.title} | ${STORE_NAME}`;
  const description = metaDescription(
    descriptionExcerpt(product.description),
    `${product.title} - ${STORE_NAME}'de uygun fiyatla.`,
  );
  const url = absoluteUrl(origin, `/urun/${product.slug}`);
  const first = product.photos.find((p) => p.is_primary) ?? product.photos[0] ?? product.image;
  const crumbs = [
    ...product.breadcrumbs.map((c) => ({ name: c.name, path: `/kategori/${c.slug}` })),
    { name: product.title, path: `/urun/${product.slug}` },
  ];
  return {
    meta: [
      { title },
      { name: "description", content: description },
      ...openGraph({
        title,
        description,
        url,
        type: "product",
        image: first ? largestUrl(first, origin) : undefined,
      }),
    ],
    // The canonical ignores any colour query: it is always the bare product URL.
    links: [{ rel: "canonical", href: url }],
    scripts: [
      jsonLdScript(productJsonLd(product, origin)),
      jsonLdScript(breadcrumbJsonLd(crumbs, origin)),
    ],
  };
}

export function listingHead(o: {
  title: string;
  path: string;
  search: BrowseSearch;
  kind: "category" | "search";
  origin: string;
  trail?: { name: string; slug: string }[];
  /** The Category's own SEO fields; each falls back to the generated text when empty. */
  seoTitle?: string;
  seoDescription?: string;
}): HeadResult {
  const title = `${o.seoTitle?.trim() || o.title} | ${STORE_NAME}`;
  const description =
    o.seoDescription?.trim() || `${o.title} - ${STORE_NAME} ürünlerini inceleyin.`;
  const url = listingCanonical(o.path, o.search, o.origin);
  const indexable = isIndexableListing(o.search, o.kind);
  return {
    meta: [
      { title },
      { name: "description", content: description },
      ...(indexable ? [] : [{ name: "robots", content: "noindex, follow" }]),
      ...openGraph({ title, description, url, type: "website" }),
    ],
    // Only indexable views self-canonicalise; noindex views carry no conflicting canonical.
    links: o.kind === "category" && indexable ? [{ rel: "canonical", href: url }] : [],
    scripts: o.trail?.length
      ? [
          jsonLdScript(
            breadcrumbJsonLd(
              o.trail.map((c) => ({ name: c.name, path: `/kategori/${c.slug}` })),
              o.origin,
            ),
          ),
        ]
      : [],
  };
}

/** A Collection page: always indexable, one URL, no filters. */
export function collectionHead(
  collection: { name: string; slug: string; description: string; image?: Sized | null },
  origin: string,
): HeadResult {
  const title = `${collection.name} | ${STORE_NAME}`;
  const description = metaDescription(
    collection.description,
    `${collection.name} - ${STORE_NAME} koleksiyonunu inceleyin.`,
  );
  const path = `/collections/${collection.slug}`;
  const url = absoluteUrl(origin, path);
  return {
    meta: [
      { title },
      { name: "description", content: description },
      ...openGraph({
        title,
        description,
        url,
        type: "website",
        image: collection.image ? largestUrl(collection.image, origin) : undefined,
      }),
    ],
    links: [{ rel: "canonical", href: url }],
    scripts: [jsonLdScript(breadcrumbJsonLd([{ name: collection.name, path }], origin))],
  };
}

export function homeHead(
  origin: string,
  details?: { seller?: PublicSettings["seller"]; returnsPath?: string | null },
): HeadResult {
  const description = `${STORE_NAME}: yeni gelen ürünler ve kategoriler.`;
  return {
    meta: [
      { title: STORE_NAME },
      { name: "description", content: description },
      ...openGraph({ title: STORE_NAME, description, url: origin, type: "website" }),
    ],
    links: [{ rel: "canonical", href: origin }],
    scripts: [jsonLdScript(organizationJsonLd(STORE_NAME, origin, details))],
  };
}
