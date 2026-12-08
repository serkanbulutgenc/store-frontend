// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProductSearch } from "../product-search";
import type { ProductDetail } from "../queries";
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
} as unknown as ProductDetail;

const numbered = {
  ...product,
  variants: [variant(5, BLACK, "36", 4, "100.00"), variant(6, BLACK, "38", 4, "120.00")],
} as ProductDetail;

const page = (initial: ProductSearch, shown = product) =>
  renderInStorefront(<ProductPage product={shown} similar={[]} initial={initial} />);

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
