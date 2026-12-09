// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GoogleFeedScreen } from "./google-feed-screen";

const api = vi.hoisted(() => ({ GET: vi.fn() }));
vi.mock("@/lib/api/clients", () => ({ adminApi: api }));

const FEED = "https://aura.example/feeds/google.xml";

type Row = {
  id: number;
  title: string;
  left_out: boolean;
  reasons: string[];
  flags: { code: string; skus: string[] }[];
};

async function show(products: Row[]) {
  api.GET.mockResolvedValue({ data: { feed_url: FEED, products } });
  const root = createRootRoute({
    component: () => (
      <Suspense>
        <GoogleFeedScreen />
      </Suspense>
    ),
  });
  const edit = createRoute({
    getParentRoute: () => root,
    path: "/admin/products/$productId",
  });
  const router = createRouter({
    routeTree: root.addChildren([edit]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { name: "Google Merchant Center" });
  return userEvent.setup();
}

const row = (title: string) => within(screen.getByRole("row", { name: new RegExp(title) }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Google feed screen", () => {
  it("shows the feed address to copy into Merchant Center", async () => {
    const user = await show([]);
    expect((screen.getByLabelText("Akış adresi") as HTMLInputElement).value).toBe(FEED);
    const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    await user.click(screen.getByRole("button", { name: "Kopyala" }));
    expect(write).toHaveBeenCalledWith(FEED);
  });

  it("says so when nothing is left out or flagged", async () => {
    await show([]);
    expect(screen.getByText("Yayındaki tüm ürünler Google akışında.")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("lists a left-out Product with every reason and a link to its edit screen", async () => {
    await show([
      {
        id: 7,
        title: "Elbise",
        left_out: true,
        reasons: [
          "kept_out",
          "no_brand",
          "no_image",
          "no_description",
          "no_gender",
          "no_age_group",
          "zero_price",
        ],
        flags: [],
      },
    ]);
    const elbise = row("Elbise");
    expect(elbise.getByText("Akışta değil")).toBeTruthy();
    for (const reason of [
      "Google'dan hariç tutuldu",
      "Marka yok",
      "Hazır fotoğraf yok",
      "Açıklama yok",
      "Cinsiyet yok",
      "Yaş grubu yok",
      "Fiyat sıfır",
    ])
      expect(elbise.getByText(reason)).toBeTruthy();
    expect(elbise.getByRole("link", { name: "Elbise" }).getAttribute("href")).toBe(
      "/admin/products/7",
    );
  });

  it("lists a flagged Product that is still in the feed, naming the Variants", async () => {
    await show([
      {
        id: 8,
        title: "Etek",
        left_out: false,
        reasons: [],
        flags: [
          { code: "zero_price", skus: ["ETK-5"] },
          { code: "missing_barcode", skus: ["ETK-4"] },
          { code: "invalid_barcode", skus: ["ETK-1", "ETK-2"] },
          { code: "barcode_not_sent", skus: ["ETK-3"] },
          { code: "small_image", skus: [] },
        ],
      },
    ]);
    const etek = row("Etek");
    expect(etek.getByText("Akışta, uyarı var")).toBeTruthy();
    expect(etek.getByText("Fiyat sıfır, akışa girmedi: ETK-5")).toBeTruthy();
    expect(etek.getByText("Barkod yok: ETK-4")).toBeTruthy();
    expect(etek.getByText("Geçerli GTIN değil: ETK-1, ETK-2")).toBeTruthy();
    expect(etek.getByText("Barkod Google'a gönderilmiyor: ETK-3")).toBeTruthy();
    expect(etek.getByText("Fotoğraf 500 pikselden küçük")).toBeTruthy();
  });
});
