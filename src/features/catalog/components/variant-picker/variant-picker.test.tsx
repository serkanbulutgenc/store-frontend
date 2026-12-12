import { describe, expect, it } from "vitest";
import type { ProductCard, ProductDetail } from "../../queries";
import { renderInStorefront } from "../render-in-storefront";
import { CardAddButton } from "./card-add-button";
import { VariantPickerContent } from "./variant-picker-dialog";

const card: ProductCard = {
  id: 1,
  slug: "elbise",
  title: "Keten Elbise",
  price: "100.00",
  old_price: null,
  shelf_price: null,
  campaign_percentage: null,
  rating_average: null,
  rating_count: 0,
  sold_out: false,
  colours: [],
  image: null,
};

const red = { id: 10, name: "Kırmızı", hex_code: "#cc0000", sold_out: false };
const blue = { id: 20, name: "Mavi", hex_code: "#0000cc", sold_out: false };
const SIZES: Record<string, number> = { S: 31, M: 32 };
const value = (id: number, name: string) => ({ id, name, hex_code: null, sold_out: false });
const options: ProductDetail["options"] = [
  {
    id: 1,
    name: "Renk",
    meaning: "colour",
    changes_photos: true,
    values: [red, blue],
  },
  {
    id: 2,
    name: "Beden",
    meaning: "size",
    changes_photos: false,
    values: [value(31, "S"), value(32, "M")],
  },
];
const variant = (id: number, colour: typeof red, size: string, available: number) => ({
  id,
  colour,
  size,
  option_value_ids: [colour.id, SIZES[size] ?? 0],
  available,
  in_stock: available > 0,
  remaining: null,
  price: "100.00",
  shelf_price: "100.00",
  sku: `SKU-${id}`,
  gtin: null,
  path: `/urun/keten-elbise?o1=${colour.id}&o2=${SIZES[size]}`,
});

const product: ProductDetail = {
  ...card,
  attributes: [],
  brand: { id: 1, name: "Markam", logo_url: null },
  breadcrumbs: [],
  colours: [red, blue],
  description: "Uzun açıklama metni",
  feed_group_id: "p1",
  fit_note: "Dar kalıp, bir beden büyük alın.",
  has_size_guide: true,
  is_hygiene: false,
  options,
  photos: [],
  variants: [variant(1, red, "S", 5), variant(2, red, "M", 0), variant(3, blue, "S", 5)],
};

describe("CardAddButton", () => {
  it("is one labelled button", () => {
    const out = renderInStorefront(<CardAddButton product={card} />);

    expect(out.match(/<button/g)).toHaveLength(1);
    expect(out).toContain('aria-label="Keten Elbise sepete ekle"');
    expect(out).not.toContain("Hızlı bakış");
  });

  it("is absent from a sold-out card", () => {
    expect(renderInStorefront(<CardAddButton product={{ ...card, sold_out: true }} />)).toBe("");
  });
});

describe("VariantPickerContent", () => {
  const html = (over: Partial<ProductDetail> = {}) =>
    renderInStorefront(
      <VariantPickerContent product={{ ...product, ...over }} onClose={() => {}} />,
    );

  it("shows the title, price, Colour, Sizes, guide, Fit note, quantity and product link", () => {
    const out = html();

    for (const text of [
      "Keten Elbise",
      "₺100,00",
      "Renk: Kırmızı",
      "Beden tablosu",
      "Dar kalıp, bir beden büyük alın.",
      'aria-label="Adedi artır"',
      'href="/urun/elbise"',
      "Ürün detayları",
    ])
      expect(out).toContain(text);
  });

  it("asks for a Size and lets a sold-out one be selected", () => {
    const out = html();

    expect(out).toContain("Beden seçin");
    expect(out).toContain("Beden</legend>");
    const soldOut = out.match(/<button[^>]*>M<span class="sr-only"> \(tükendi\)/)?.[0];
    expect(soldOut).toBeDefined();
    expect(soldOut).not.toContain("disabled");
  });

  it("leaves out the brand and the description", () => {
    const out = html();

    expect(out).not.toContain("Markam");
    expect(out).not.toContain("Uzun açıklama metni");
  });

  it("warns about returns for a hygiene Product only", () => {
    expect(html()).not.toContain("Hijyen nedeniyle");
    expect(html({ is_hygiene: true })).toContain("Hijyen nedeniyle");
  });

  it("shows an Option with one possible value as text, already chosen", () => {
    const out = html({
      options: [
        options[0] as ProductDetail["options"][number],
        { ...(options[1] as ProductDetail["options"][number]), values: [value(32, "M")] },
      ],
      variants: [variant(2, red, "M", 3), variant(4, blue, "M", 3)],
    });

    expect(out).toContain("Beden:");
    expect(out).not.toMatch(/<button[^>]*>M</);
    expect(out).not.toContain("Beden seçin");
  });

  it("puts the Size guide and Fit note beside the size Option, and shows none without one", () => {
    const withoutSize = html({
      options: [options[0] as ProductDetail["options"][number]],
      variants: [variant(1, red, "S", 5), variant(3, blue, "S", 5)].map((v) => ({
        ...v,
        option_value_ids: [v.colour.id],
      })),
    });

    expect(html()).toContain("Beden tablosu");
    expect(withoutSize).not.toContain("Beden tablosu");
    expect(withoutSize).not.toContain("Dar kalıp");
  });
});
