// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/react-router";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { accountQuery } from "@/features/account/queries";
import { reviewsQuery } from "@/features/reviews/queries";
import type { ProductDetail } from "../queries";
import { ProductPage } from "./product-page";

vi.mock("@/lib/api/clients", () => ({ storeApi: { GET: vi.fn() } }));

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(() => vi.unstubAllGlobals());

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
  description: "",
  is_hygiene: false,
  has_size_guide: false,
  fit_note: "",
  photos: [],
  variants: [],
} as unknown as ProductDetail;

const root = createRootRoute();
const router = createRouter({
  routeTree: root.addChildren([createRoute({ getParentRoute: () => root, path: "/urun/$slug" })]),
  history: createMemoryHistory({ initialEntries: ["/"] }),
});

const page = (client: QueryClient) => (
  <QueryClientProvider client={client}>
    <RouterContextProvider router={router}>
      <ProductPage product={product} similar={[]} />
    </RouterContextProvider>
  </QueryClientProvider>
);

describe("Product page hydration", () => {
  it("matches the server's HTML when the browser already holds the reviews and the account", async () => {
    // The server knows neither. In the browser another component (the header, say) can have
    // fetched them before this page hydrates.
    const html = renderToString(page(new QueryClient()));
    const warm = new QueryClient();
    warm.setQueryData(reviewsQuery("elbise", 1).queryKey, {
      page: 1,
      count: 3,
      page_size: 10,
      average: 4.5,
      items: [],
    });

    warm.setQueryData(accountQuery.queryKey, null);

    const box = document.createElement("div");
    box.innerHTML = html;
    document.body.append(box);
    const mismatches: unknown[] = [];
    await act(async () => {
      hydrateRoot(box, page(warm), {
        onRecoverableError: (e) => mismatches.push(String((e as Error).message).slice(0, 1500)),
      });
    });

    expect(mismatches).toEqual([]);
    // Once hydrated, the count shows.
    expect(box.querySelector('[role="tab"][id$="trigger-reviews"]')?.textContent).toContain("(3)");
  });
});
