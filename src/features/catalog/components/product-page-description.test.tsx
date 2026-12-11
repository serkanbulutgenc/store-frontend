// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProductDetail } from "../queries";
import { ProductPage } from "./product-page";
import { renderInStorefront } from "./render-in-storefront";

vi.mock("@/lib/api/clients", () => ({ storeApi: { GET: vi.fn() } }));

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(() => vi.unstubAllGlobals());

// Longer than the excerpt in the page's meta description, so only the full text carries the end.
const description = `## Kumaş\n\n${"Yumuşak dokulu keten karışımı. ".repeat(8)}\n\nSon satır: elde yıkayın.`;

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
  colours: [],
  options: [],
  breadcrumbs: [],
  attributes: [],
  description,
  is_hygiene: false,
  has_size_guide: false,
  fit_note: "",
  photos: [],
  variants: [],
} as unknown as ProductDetail;

/** The tab panel of the server-rendered page that holds `text`. */
function panelWith(text: string) {
  const html = renderInStorefront(<ProductPage product={product} similar={[]} />);
  const page = new DOMParser().parseFromString(html, "text/html");
  return [...page.querySelectorAll('[role="tabpanel"]')].find((p) => p.textContent?.includes(text));
}

describe("Product page Description tab, as the server renders it", () => {
  it("carries the whole Description", () => {
    expect(panelWith("Son satır: elde yıkayın.")).toBeDefined();
  });

  it("keeps it hidden while another tab is open", () => {
    const panel = panelWith("Son satır: elde yıkayın.");
    expect(panel?.getAttribute("data-state")).toBe("inactive");
    // No stylesheet here: this is the class that hides an inactive panel.
    expect(panel?.classList).toContain("data-[state=inactive]:hidden");
  });
});
