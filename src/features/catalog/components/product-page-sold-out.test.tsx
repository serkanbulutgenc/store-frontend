// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/react-router";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type PublicSettings, settingsQuery } from "@/features/basket/queries";
import type { ProductDetail } from "../queries";
import { optioned } from "./legacy-fixture";
import { ProductPage } from "./product-page";
import { VariantPickerContent } from "./variant-picker/variant-picker-dialog";

vi.mock("@/lib/api/clients", () => ({
  storeApi: { GET: vi.fn(() => new Promise(() => {})) },
}));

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
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const BLACK = { id: 10, name: "Siyah", hex_code: "#000000" };
const RED = { id: 20, name: "Kırmızı", hex_code: "#cc0000" };

const variant = (
  id: number,
  colour: typeof RED,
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
  shelf_price: price,
  available,
  in_stock: available > 0,
  remaining: null,
});

const photo = (id: number, colour_id: number, alt: string) => ({
  id,
  colour_id,
  option_value_id: colour_id,
  is_primary: false,
  alt,
  sizes: [{ width: 400, url: `/media/${id}.webp` }],
});

const legacy = {
  id: 1,
  slug: "elbise",
  title: "Elbise",
  price: "100.00",
  old_price: null,
  shelf_price: "100.00",
  campaign_percentage: null,
  sold_out: false,
  rating_average: null,
  rating_count: 0,
  colours: [
    { ...RED, sold_out: true },
    { ...BLACK, sold_out: false },
  ],
  breadcrumbs: [],
  attributes: [],
  description: "",
  is_hygiene: false,
  has_size_guide: false,
  fit_note: "",
  photos: [photo(1, BLACK.id, "Siyah elbise"), photo(2, RED.id, "Kırmızı elbise")],
  variants: [
    variant(1, BLACK, "S", 4, "100.00"),
    variant(2, BLACK, "M", 4, "100.00"),
    variant(3, RED, "S", 0, "120.00"),
    variant(4, RED, "M", 0, "120.00"),
  ],
};
const product = optioned(legacy) as unknown as ProductDetail;

function open(
  { alerts }: { alerts: boolean },
  node = <ProductPage product={product} similar={[]} />,
) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(settingsQuery.queryKey, {
    stock_alerts_enabled: alerts,
  } as PublicSettings);
  const root = createRootRoute();
  const router = createRouter({
    routeTree: root.addChildren([createRoute({ getParentRoute: () => root, path: "/urun/$slug" })]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(
    <QueryClientProvider client={client}>
      <RouterContextProvider router={router}>{node}</RouterContextProvider>
    </QueryClientProvider>,
  );
}

const choose = (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }));
const sizes = () => within(screen.getByRole("group", { name: "Beden" }));
const HINT = "Haber almak için beden seçin";

describe("Choosing a sold-out colour", () => {
  it("shows its Photos and its sizes as sold out", async () => {
    open({ alerts: false });
    await choose("Kırmızı (tükendi)");
    expect(screen.queryAllByRole("img", { name: "Kırmızı elbise" })).not.toHaveLength(0);
    expect(screen.queryAllByRole("img", { name: "Siyah elbise" })).toHaveLength(0);
    expect(sizes().getAllByRole("button", { name: /\(tükendi\)/ })).toHaveLength(2);
  });

  it("shows a size's own price once it is picked", async () => {
    open({ alerts: false });
    await choose("Kırmızı (tükendi)");
    expect(document.body.textContent).not.toContain("120,00");
    await userEvent.click(sizes().getByRole("button", { name: /^M/ }));
    expect(document.body.textContent).toContain("120,00");
  });

  it("asks for a size while Stock alerts are on, then offers one for it", async () => {
    open({ alerts: true });
    expect(screen.queryByText(HINT)).toBeNull();
    await choose("Kırmızı (tükendi)");
    expect(screen.getByText(HINT)).toBeTruthy();
    await userEvent.click(sizes().getByRole("button", { name: /^M/ }));
    expect(screen.queryByText(HINT)).toBeNull();
    expect(screen.getByRole("button", { name: "Haber ver" })).toBeTruthy();
  });

  it("offers no Stock alert while they are off", async () => {
    open({ alerts: false });
    await choose("Kırmızı (tükendi)");
    expect(screen.queryByText(HINT)).toBeNull();
    await userEvent.click(sizes().getByRole("button", { name: /^M/ }));
    expect(screen.queryByRole("button", { name: "Haber ver" })).toBeNull();
  });
});

describe("Choosing a sold-out colour in the card pop-up", () => {
  it("crosses it out, says Tükendi and asks for a size", async () => {
    open({ alerts: true }, <VariantPickerContent product={product} onClose={() => {}} />);
    const red = screen.getByRole("button", { name: "Kırmızı (tükendi)" });
    expect(red.querySelector("[data-crossed-out]")).toBeTruthy();
    await userEvent.click(red);
    expect(screen.getByRole("button", { name: "Tükendi" })).toHaveProperty("disabled", true);
    expect(screen.getByText(HINT)).toBeTruthy();
  });
});
