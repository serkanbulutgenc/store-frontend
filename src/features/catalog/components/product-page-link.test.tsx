// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProductDetail } from "../queries";
import { linkTo, optioned } from "./legacy-fixture";
import { ProductPage } from "./product-page";
import { renderInStorefront } from "./render-in-storefront";

vi.mock("@/lib/api/clients", () => ({ storeApi: { GET: vi.fn() } }));

class Observer {
  observe() {}
  unobserve() {}
  disconnect() {}
}
beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", Observer);
  vi.stubGlobal("ResizeObserver", Observer);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(() => vi.unstubAllGlobals());

const sw = (id: number, name: string) => ({ id, name, hex_code: "#000000" });
const BLACK = sw(10, "Siyah");
const RED = sw(20, "Kırmızı");

const variant = (
  id: number,
  colour: typeof BLACK,
  size: string,
  available: number,
  price: string,
) => ({
  id,
  sku: `SKU-${id}`,
  colour,
  size,
  path: `/urun/elbise?colour=${colour.id}&size=${size}`,
  price,
  shelf_price: null,
  available,
  in_stock: available > 0,
  remaining: null,
});

const product = {
  id: 1,
  slug: "elbise",
  title: "Elbise",
  price: "100.00",
  old_price: null,
  shelf_price: null,
  campaign_percentage: null,
  sold_out: false,
  rating_average: null,
  rating_count: 0,
  colours: [BLACK, RED],
  breadcrumbs: [],
  attributes: [],
  description: "",
  is_hygiene: false,
  has_size_guide: false,
  fit_note: "",
  photos: [],
  variants: [
    variant(1, BLACK, "S", 4, "100.00"),
    variant(2, BLACK, "M", 4, "100.00"),
    variant(3, RED, "S", 0, "120.00"),
    variant(4, RED, "M", 4, "120.00"),
  ],
};

const optionedProduct = optioned(product) as unknown as ProductDetail;

const numbered = optioned({
  ...product,
  variants: [variant(5, BLACK, "36", 4, "100.00"), variant(6, BLACK, "38", 4, "120.00")],
}) as unknown as ProductDetail;

/** `named` is the colour and size a link points at; it is sent as the Option parameters. */
const page = (named: { colour?: number; size?: string | number }, shown = optionedProduct) =>
  renderInStorefront(
    <ProductPage
      product={shown}
      similar={[]}
      initial={linkTo(shown as unknown as Parameters<typeof linkTo>[0], named)}
    />,
  );

const pressed = (html: string, label: string) =>
  new RegExp(
    `aria-label="${label}"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*aria-label="${label}"`,
  ).test(html);
const sizePressed = (html: string, size: string) =>
  new RegExp(`aria-pressed="true"[^>]*>${size}(<|\\s)`).test(html);

describe("Product page opened from a Variant link", () => {
  it("opens with the named colour and size selected, in the server-rendered page", () => {
    const html = page({ colour: 20, size: "M" });
    expect(pressed(html, "Kırmızı")).toBe(true);
    expect(sizePressed(html, "M")).toBe(true);
    expect(html).toContain("Sepete ekle");
  });

  it("shows the price of the chosen Variant when it differs from the Product's", () => {
    expect(page({ colour: 20, size: "M" })).toContain("120,00");
    expect(page({ colour: 10, size: "M" })).not.toContain("120,00");
  });

  it("says so when the named Variant is sold out", () => {
    const html = page({ colour: 20, size: "S" });
    expect(sizePressed(html, "S")).toBe(true);
    expect(html).toContain("Tükendi");
    expect(html).not.toContain("Sepete ekle");
  });

  it("selects a numbered size, which the router delivers as a number", () => {
    const html = page({ colour: 10, size: 38 }, numbered);
    expect(sizePressed(html, "38")).toBe(true);
    expect(html).toContain("120,00");
    expect(html).toContain("Sepete ekle");
  });

  it("opens with the default choice when the link is outdated", () => {
    const html = page({ colour: 99, size: "XL" });
    expect(pressed(html, "Siyah")).toBe(true);
    expect(html).toContain("Beden seçin");
  });
});

const redSoldOut = {
  ...product,
  colours: [
    { ...RED, sold_out: true },
    { ...BLACK, sold_out: false },
  ],
  variants: [
    variant(3, RED, "S", 0, "120.00"),
    variant(4, RED, "M", 0, "120.00"),
    variant(1, BLACK, "S", 4, "100.00"),
    variant(2, BLACK, "M", 4, "100.00"),
  ],
};
const redSoldOutOptioned = optioned(redSoldOut) as unknown as ProductDetail;

/** The colour button with this accessible name, as it stands in the server's HTML. */
const swatch = (html: string, label: string) =>
  new DOMParser().parseFromString(html, "text/html").querySelector(`button[aria-label="${label}"]`);

describe("Product page of a Product with a sold-out colour", () => {
  it("crosses that colour out and names it as sold out, still choosable", () => {
    const html = page({}, redSoldOutOptioned);
    const red = swatch(html, "Kırmızı (tükendi)");
    expect(red?.querySelector("[data-crossed-out]")).toBeTruthy();
    expect(red?.hasAttribute("disabled")).toBe(false);
    expect(swatch(html, "Siyah")?.querySelector("[data-crossed-out]")).toBeNull();
  });
});

describe("Colour heading", () => {
  it("says the chosen colour is sold out", () => {
    expect(page({ colour: 20 }, redSoldOutOptioned)).toContain("Renk: Kırmızı (tükendi)</legend>");
    expect(page({ colour: 10 }, redSoldOutOptioned)).toContain("Renk: Siyah</legend>");
  });
});

const addButton = (html: string) =>
  [...new DOMParser().parseFromString(html, "text/html").querySelectorAll("button")].find((b) =>
    ["Tükendi", "Beden seçin", "Sepete ekle"].includes(b.textContent ?? ""),
  );

describe("A sold-out colour with no size chosen", () => {
  it("says Tükendi on the button instead of asking for a size", () => {
    const sold = addButton(page({ colour: 20 }, redSoldOutOptioned));
    expect(sold?.textContent).toBe("Tükendi");
    expect(sold?.hasAttribute("disabled")).toBe(true);
    expect(addButton(page({ colour: 10 }, redSoldOutOptioned))?.textContent).toBe("Beden seçin");
  });
});

describe("Which colour a Product with a sold-out one opens on", () => {
  it("opens on the sold-out colour a Variant link names, with its size", () => {
    const html = page({ colour: 20, size: "M" }, redSoldOutOptioned);
    expect(pressed(html, "Kırmızı \\(tükendi\\)")).toBe(true);
    expect(sizePressed(html, "M")).toBe(true);
    expect(html).toContain("120,00");
  });

  it("starts on a colour with stock when the link names none", () => {
    // Red is listed first, so only the stock rule can pick Black.
    expect(pressed(page({}, redSoldOutOptioned), "Siyah")).toBe(true);
  });
});

describe("A picked sold-out size", () => {
  it("stays struck through and readable on the dark chip", () => {
    const html = page({ colour: 20, size: "M" }, redSoldOutOptioned);
    const chip = [
      ...new DOMParser()
        .parseFromString(html, "text/html")
        .querySelectorAll('button[aria-pressed="true"]'),
    ].find((b) => b.textContent?.startsWith("M"));
    expect(chip?.classList).toContain("line-through");
    expect(chip?.classList).toContain("text-primary-foreground");
    expect(chip?.classList).not.toContain("text-muted-foreground");
  });
});
