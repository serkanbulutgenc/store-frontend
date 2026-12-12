// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Basket, BasketLine } from "../queries";
import { BasketPreview } from "./basket-preview";

// The one fake: the network, below the API client.
const { serverFetch } = vi.hoisted(() => ({
  serverFetch: vi.fn<(req: Request) => Promise<Response>>(),
}));
vi.mock("@/lib/api/server-fetch", () => ({ serverFetch }));

const DRESS: BasketLine = {
  id: 11,
  variant_id: 101,
  sku: "ELB-S",
  slug: "keten-elbise",
  title: "Keten Elbise",
  colour: { name: "Bej", hex_code: "#d9c7a7" },
  size: "S",
  options: [
    { name: "Renk", value: "Bej", hex_code: "#d9c7a7" },
    { name: "Beden", value: "S", hex_code: null },
  ],
  quantity: 2,
  unit_price: "349.90",
  line_total: "699.80",
  available: 5,
  is_hygiene: false,
  price_changed: false,
  previous_unit_price: null,
  problem: null,
  image: { alt: "Bej keten elbise", sizes: [{ width: 400, url: "/media/elbise.jpg" }] },
};
const SHIRT: BasketLine = {
  ...DRESS,
  id: 12,
  variant_id: 102,
  sku: "GOM-M",
  slug: "poplin-gomlek",
  title: "Poplin Gömlek",
  colour: { name: "Beyaz", hex_code: "#ffffff" },
  size: "M",
  options: [
    { name: "Renk", value: "Beyaz", hex_code: "#ffffff" },
    { name: "Beden", value: "M", hex_code: null },
  ],
  quantity: 1,
  unit_price: "200.00",
  line_total: "200.00",
  image: null,
};

const basketOf = (lines: BasketLine[], subtotal: string): Basket => ({
  lines,
  subtotal,
  item_count: lines.reduce((n, l) => n + l.quantity, 0),
  has_problems: lines.some((l) => l.problem),
  campaigns: [],
  voucher: null,
});

let basket: Basket;

async function open({ url = "/", lines = [DRESS, SHIRT], subtotal = "899.80" } = {}) {
  basket = basketOf(lines, subtotal);
  const root = createRootRoute({
    component: () => (
      <>
        <BasketPreview />
        <button type="button">Sonraki</button>
        <Outlet />
      </>
    ),
  });
  const paths = ["/", "/urun/$slug", "/sepet", "/odeme", "/ara"];
  const router = createRouter({
    routeTree: root.addChildren(
      paths.map((path) => createRoute({ getParentRoute: () => root, path })),
    ),
    history: createMemoryHistory({ initialEntries: [url] }),
  });
  await router.load();
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByRole("button", { name: "Sonraki" });
  return { router, user: userEvent.setup() };
}

const preview = () => screen.queryByRole("region", { name: "Sepet önizlemesi" });
const inPreview = () => within(preview() as HTMLElement);
const icon = (name = "Sepet, 3 ürün") => screen.findByRole("link", { name });
const rows = () => inPreview().queryAllByRole("listitem");
const href = (name: string) => inPreview().getByRole("link", { name }).getAttribute("href");
// user-event omits `relatedTarget`, so React reads a mouse moving from the icon into the
// preview as leaving both. Mouse clicks inside it use `fireEvent`; the e2e test moves a real one.

beforeEach(() => {
  window.scrollTo = () => {};
  serverFetch.mockReset();
  serverFetch.mockImplementation(async () => Response.json(basket));
});
afterEach(cleanup);

describe("Basket preview", () => {
  it("shows each line, the subtotal and the way to the basket on hover", async () => {
    const { user } = await open();
    const link = await icon();
    expect(preview()).toBeNull();

    await user.hover(link);

    const [dress, shirt] = rows();
    expect(rows()).toHaveLength(2);
    for (const text of ["Keten Elbise", "Bej · S", "2 adet", "₺699,80"])
      expect(dress?.textContent).toContain(text);
    for (const text of ["Poplin Gömlek", "Beyaz · M", "1 adet", "₺200,00"])
      expect(shirt?.textContent).toContain(text);
    expect(inPreview().getByRole("img", { name: "Bej keten elbise" })).toBeTruthy();
    expect(href("Keten Elbise")).toBe("/urun/keten-elbise");
    expect(preview()?.textContent).toContain("Ara toplam₺899,80");
    expect(href("Sepete git")).toBe("/sepet");
  });

  it("closes when the mouse leaves, and a click goes to the basket page", async () => {
    const { router, user } = await open();
    const link = await icon();
    await user.hover(link);
    await user.unhover(link);
    expect(preview()).toBeNull();

    await user.click(link);
    await waitFor(() => expect(router.state.location.pathname).toBe("/sepet"));
    expect(preview()).toBeNull();
  });

  it("says an empty Basket is empty and offers shopping", async () => {
    const { user } = await open({ lines: [], subtotal: "0.00" });
    await user.hover(await icon("Sepet"));
    expect(preview()?.textContent).toContain("Sepetiniz boş.");
    expect(href("Alışverişe başla")).toBe("/ara");
    expect(preview()?.textContent).not.toContain("Ara toplam");
  });

  it("removes a line on one press and ends on the empty state", async () => {
    const { user } = await open();
    await user.hover(await icon());
    const removed: string[] = [];
    serverFetch.mockImplementation(async (req) => {
      if (req.method === "DELETE") {
        removed.push(new URL(req.url).pathname);
        const lines = basket.lines.filter((l) => !req.url.endsWith(`/${l.id}`));
        basket = basketOf(lines, lines.length ? "200.00" : "0.00");
      }
      return Response.json(basket);
    });

    fireEvent.click(inPreview().getByRole("button", { name: "Keten Elbise ürününü kaldır" }));

    await icon("Sepet, 1 ürün");
    expect(removed).toEqual(["/api/store/basket/lines/11"]);
    expect(rows()).toHaveLength(1);
    expect(preview()?.textContent).toContain("Ara toplam₺200,00");

    fireEvent.click(inPreview().getByRole("button", { name: "Poplin Gömlek ürününü kaldır" }));

    await icon("Sepet");
    expect(preview()?.textContent).toContain("Sepetiniz boş.");
  });

  it("says under the line why a removal failed, and stays open", async () => {
    const { user } = await open();
    await user.hover(await icon());
    serverFetch.mockImplementation(async (req) =>
      req.method === "DELETE"
        ? Response.json({ code: "conflict", message: "Sepet güncellenemedi." }, { status: 409 })
        : Response.json(basket),
    );

    fireEvent.click(inPreview().getByRole("button", { name: "Keten Elbise ürününü kaldır" }));

    const alert = await inPreview().findByRole("alert");
    expect(alert.textContent).toBe("Sepet güncellenemedi.");
    expect(rows()[0]?.contains(alert)).toBe(true);
    expect(rows()).toHaveLength(2);
  });

  it("warns about a line with a stock problem or a changed price", async () => {
    const { user } = await open({
      lines: [
        { ...DRESS, problem: "sold_out", available: 0 },
        { ...SHIRT, price_changed: true, previous_unit_price: "250.00" },
      ],
    });
    await user.hover(await icon());

    const [dress, shirt] = rows();
    expect(dress?.textContent).toContain("Bu ürün tükendi. Devam etmek için sepetinizden çıkarın.");
    expect(shirt?.textContent).toContain("Fiyatı düştü: ₺250,00 → ₺200,00 / adet");
  });

  it("opens on keyboard focus, is tabbed into, and closes on Escape or tabbing past", async () => {
    const { user } = await open({ lines: [DRESS], subtotal: "699.80" });
    const link = await icon("Sepet, 2 ürün");

    await user.tab();
    expect(document.activeElement).toBe(link);
    expect(link.getAttribute("aria-expanded")).toBe("true");
    expect(preview()).toBeTruthy();

    await user.tab();
    expect(preview()?.contains(document.activeElement)).toBe(true);
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(link);
    expect(preview()).toBeNull();
    expect(link.getAttribute("aria-expanded")).toBe("false");

    await user.tab({ shift: true });
    await user.tab();
    // Title, remove, "Sepete git", then out of the preview.
    for (let i = 0; i < 4; i++) await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Sonraki" }));
    expect(preview()).toBeNull();
  });

  it("follows the link on Enter", async () => {
    const { router, user } = await open();
    await icon();
    await user.tab();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(router.state.location.pathname).toBe("/sepet"));
    expect(preview()).toBeNull();
  });

  it("goes to the basket page on a tap without opening", async () => {
    const { router, user } = await open();
    await user.pointer({ keys: "[TouchA]", target: await icon() });
    expect(preview()).toBeNull();
    await waitFor(() => expect(router.state.location.pathname).toBe("/sepet"));
  });

  // user-event has no pen, so its events are sent one by one.
  it("goes to the basket page on a pen press without opening", async () => {
    const { router } = await open();
    const link = await icon();
    fireEvent.pointerEnter(link, { pointerType: "pen" });
    expect(preview()).toBeNull();
    fireEvent.pointerDown(link, { pointerType: "pen" });
    fireEvent.click(link);
    expect(preview()).toBeNull();
    await waitFor(() => expect(router.state.location.pathname).toBe("/sepet"));
  });

  it("closes once a link in it is followed", async () => {
    const { router, user } = await open();
    await user.hover(await icon());
    fireEvent.click(inPreview().getByRole("link", { name: "Keten Elbise" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/urun/keten-elbise"));
    expect(preview()).toBeNull();
  });

  it.each(["/sepet", "/odeme"])("stays a plain link on %s", async (url) => {
    const { user } = await open({ url });
    const link = await icon();
    await user.hover(link);
    await user.tab();
    expect(document.activeElement).toBe(link);
    expect(preview()).toBeNull();
    expect(link.hasAttribute("aria-expanded")).toBe(false);
  });

  it("opens nothing until the Basket has loaded", async () => {
    serverFetch.mockImplementation(() => new Promise<Response>(() => {}));
    const { user } = await open();
    const link = await icon("Sepet");
    await user.hover(link);
    expect(preview()).toBeNull();
    expect(link.hasAttribute("aria-expanded")).toBe(false);
  });

  // A removed or disabled button drops focus to nowhere; that is not leaving the preview.
  it("stays open when focus is dropped without moving elsewhere", async () => {
    const { user } = await open();
    await icon();
    await user.tab();
    await user.tab();
    await user.tab();
    const focused = document.activeElement as HTMLElement;
    expect(preview()?.contains(focused)).toBe(true);
    act(() => focused.blur());
    expect(preview()).toBeTruthy();
  });

  // Opened by keyboard there is no pointer to move away.
  it("closes on a press elsewhere on the page, but not on one inside it", async () => {
    const { user } = await open();
    await icon();
    await user.tab();
    fireEvent.pointerDown(preview() as HTMLElement);
    expect(preview()).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(preview()).toBeNull();
  });

  it("does not come back unprompted after the page changes", async () => {
    const { router, user } = await open();
    await icon();
    await user.tab();
    expect(preview()).toBeTruthy();
    await act(() => router.navigate({ to: "/sepet" }));
    act(() => (document.activeElement as HTMLElement).blur());
    await act(() => router.navigate({ to: "/" }));
    expect(preview()).toBeNull();
  });

  it("keeps the focus when a removed line takes it, so Escape still returns to the icon", async () => {
    const { user } = await open();
    const link = await icon();
    serverFetch.mockImplementation(async (req) => {
      if (req.method === "DELETE") basket = basketOf([SHIRT], "200.00");
      return Response.json(basket);
    });
    await user.tab();
    await user.tab();
    await user.tab();
    await user.keyboard("{Enter}");
    await icon("Sepet, 1 ürün");
    expect(preview()?.contains(document.activeElement)).toBe(true);

    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(link);
    expect(preview()).toBeNull();
  });

  it("says why a removal failed even on a line that already has a problem", async () => {
    const { user } = await open({ lines: [{ ...DRESS, problem: "sold_out", available: 0 }] });
    await user.hover(await icon("Sepet, 2 ürün"));
    serverFetch.mockImplementation(async (req) =>
      req.method === "DELETE"
        ? Response.json({ code: "conflict", message: "Sepet güncellenemedi." }, { status: 409 })
        : Response.json(basket),
    );

    fireEvent.click(inPreview().getByRole("button", { name: "Keten Elbise ürününü kaldır" }));

    await inPreview().findByText("Sepet güncellenemedi.");
    expect(
      inPreview()
        .getAllByRole("alert")
        .map((a) => a.textContent),
    ).toEqual(["Bu ürün tükendi. Devam etmek için sepetinizden çıkarın.", "Sepet güncellenemedi."]);
  });

  // The quantity cannot be changed in the preview, so the warning says where it can.
  it("sends the Shopper to the basket page to lower a quantity", async () => {
    const { user } = await open({
      lines: [{ ...DRESS, problem: "insufficient_stock", available: 1 }],
    });
    await user.hover(await icon("Sepet, 2 ürün"));
    expect(inPreview().getByRole("alert").textContent).toBe(
      "Stokta yalnızca 1 adet var. Sepete giderek adedi düşürün.",
    );
  });

  it("sends one removal however often the button is pressed meanwhile", async () => {
    const { user } = await open();
    await user.hover(await icon());
    let removals = 0;
    let answer = () => {};
    serverFetch.mockImplementation((req) => {
      if (req.method !== "DELETE") return Promise.resolve(Response.json(basket));
      removals += 1;
      if (removals > 1) return Promise.resolve(Response.json(basket));
      return new Promise<Response>((resolve) => {
        answer = () => resolve(Response.json(basket)); // the line stays, so a queued press would run
      });
    });
    const button = inPreview().getByRole("button", { name: "Keten Elbise ürününü kaldır" });

    fireEvent.click(button);
    await waitFor(() => expect(button.getAttribute("aria-disabled")).toBe("true"));
    fireEvent.click(button);
    answer();
    await waitFor(() => expect(button.getAttribute("aria-disabled")).toBe("false"));
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

    expect(removals).toBe(1);
  });
});
