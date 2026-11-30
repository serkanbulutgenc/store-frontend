// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Me } from "@/lib/api/me";
import { AccountMenu } from "./account-menu";

// The one fake: the network, below the API client and the allauth calls.
const { serverFetch } = vi.hoisted(() => ({
  serverFetch: vi.fn<(req: Request) => Promise<Response>>(),
}));
vi.mock("@/lib/api/server-fetch", () => ({ serverFetch }));

const CUSTOMER = { name: "Ayşe Yılmaz", email: "ayse@example.com" };
const STAFF: Me = {
  id: 1,
  email: "staff@example.com",
  name: "Personel",
  role: "staff",
  permissions: [],
  mfa_required: false,
  mfa_enrolled: false,
};

let session: "guest" | "customer" | "staff";

async function open({ as = "guest" as typeof session, url = "/urun/elbise?renk=2" } = {}) {
  session = as;
  const root = createRootRouteWithContext<{ me: Me | null }>()({
    beforeLoad: () => ({ me: session === "staff" ? STAFF : null }),
    component: () => (
      <>
        <AccountMenu />
        <button type="button">Sepet</button>
        <Outlet />
      </>
    ),
  });
  const paths = [
    "/",
    "/urun/$slug",
    "/iletisim",
    "/siparis-takip",
    "/admin",
    "/hesap",
    "/hesap/giris",
    "/hesap/kayit",
    "/hesap/siparisler",
    "/hesap/favoriler",
    "/hesap/adresler",
    "/hesap/guvenlik",
  ];
  const router = createRouter({
    routeTree: root.addChildren(
      paths.map((path) => createRoute({ getParentRoute: () => root, path })),
    ),
    history: createMemoryHistory({ initialEntries: [url] }),
    context: { me: null },
  });
  await router.load();
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByRole("button", { name: "Sepet" });
  return { router, user: userEvent.setup() };
}

const menu = () => screen.queryByRole("navigation", { name: "Hesap menüsü" });
const icon = (name: string) => screen.findByRole("link", { name, expanded: false });
const entries = () =>
  [...(menu()?.querySelectorAll("p, a, button") ?? [])].map((e) => e.textContent);
/** The two lines of text beside the icon. */
const lines = (link: Element) =>
  [...link.querySelectorAll("span > span")].map((e) => e.textContent);
const href = (name: string) =>
  within(menu() as HTMLElement)
    .getByRole("link", { name })
    .getAttribute("href");
// user-event omits `relatedTarget`, so React reads a mouse moving from the icon into the menu
// as leaving both. Mouse clicks inside the menu use `fireEvent`; the e2e test moves a real one.
const tap = (user: ReturnType<typeof userEvent.setup>, target: Element) =>
  user.pointer({ keys: "[TouchA]", target });

beforeEach(() => {
  window.scrollTo = () => {};
  serverFetch.mockReset();
  serverFetch.mockImplementation(async () =>
    session === "customer"
      ? Response.json(CUSTOMER)
      : Response.json({}, { status: session === "staff" ? 403 : 401 }),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      session = "guest";
      return new Response(null, { status: 401 });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Account menu", () => {
  it("offers a guest sign-in back to this page, register and shop links", async () => {
    const { user } = await open();
    const link = await icon("Giriş yap");
    expect(menu()).toBeNull();

    await user.hover(link);

    expect(entries()).toEqual(["Giriş yap", "Üye ol", "Sipariş takibi", "Favorilerim"]);
    const back = `/hesap/giris?redirect=${encodeURIComponent("/urun/elbise?renk=2")}`;
    expect(href("Giriş yap")).toBe(back);
    expect(link.getAttribute("href")).toBe(back);
  });

  it("keeps the return target it was given on the sign-in page", async () => {
    await open({ url: "/hesap/giris?redirect=%2Filetisim" });
    const link = await icon("Giriş yap");
    expect(link.getAttribute("href")).toBe("/hesap/giris?redirect=%2Filetisim");
  });

  it("names a Customer beside the icon and lists their account links", async () => {
    const { user } = await open({ as: "customer" });
    const link = await icon("Hesabım, Ayşe Yılmaz");
    expect(lines(link)).toEqual(["Hesabım", "Ayşe Yılmaz"]);
    await user.hover(link);
    expect(entries()).toEqual(["Ayşe Yılmaz", "Siparişlerim", "Favorilerim", "Çıkış yap"]);
  });

  it("falls back to the email of a Customer without a name", async () => {
    serverFetch.mockImplementation(async () => Response.json({ ...CUSTOMER, name: "" }));
    await open({ as: "customer" });
    const link = await icon(`Hesabım, ${CUSTOMER.email}`);
    expect(lines(link)).toEqual(["Hesabım", CUSTOMER.email]);
  });

  it("shows a guest no name", async () => {
    await open();
    expect((await icon("Giriş yap")).textContent).toBe("");
  });

  it("gives every entry an icon", async () => {
    for (const as of ["guest", "customer", "staff"] as const) {
      const { user } = await open({ as });
      const name = {
        guest: "Giriş yap",
        customer: "Hesabım, Ayşe Yılmaz",
        staff: "Yönetim paneli, Personel",
      };
      await user.hover(await icon(name[as]));
      for (const entry of menu()?.querySelectorAll("a, button") ?? [])
        expect(entry.querySelector("svg"), `${as}: ${entry.textContent}`).toBeTruthy();
      cleanup();
    }
  });

  it("offers Staff only the Dashboard and sign-out", async () => {
    const { user } = await open({ as: "staff" });
    const link = await icon("Yönetim paneli, Personel");
    expect(lines(link)).toEqual(["Yönetim paneli", "Personel"]);
    expect(link.getAttribute("href")).toBe("/admin");
    await user.hover(link);
    expect(entries()).toEqual(["Yönetim paneli", "Çıkış yap"]);
  });

  it("signs a Customer out to the home page and turns into the guest menu", async () => {
    const { router, user } = await open({ as: "customer", url: "/" });
    await user.hover(await icon("Hesabım, Ayşe Yılmaz"));
    fireEvent.click(screen.getByRole("button", { name: "Çıkış yap" }));

    const link = await icon("Giriş yap");
    expect(router.state.location.pathname).toBe("/");
    expect(menu()).toBeNull();
    await user.unhover(link);
    await user.hover(link);
    expect(entries()).toContain("Üye ol");
  });

  it("closes when the mouse leaves, and a click follows the link", async () => {
    const { router, user } = await open({ as: "customer" });
    const link = await icon("Hesabım, Ayşe Yılmaz");
    await user.hover(link);
    await user.unhover(link);
    expect(menu()).toBeNull();

    await user.click(link);
    await waitFor(() => expect(router.state.location.pathname).toBe("/hesap"));
    expect(menu()).toBeNull();
  });

  it("closes once a link in it is followed", async () => {
    const { router, user } = await open();
    await user.hover(await icon("Giriş yap"));
    fireEvent.click(screen.getByRole("link", { name: "Sipariş takibi" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/siparis-takip"));
    expect(menu()).toBeNull();
  });

  it("opens on a tap without navigating, and closes on a second tap or a tap outside", async () => {
    const { router, user } = await open();
    const link = await icon("Giriş yap");

    await tap(user, link);
    expect(menu()).toBeTruthy();
    expect(router.state.location.pathname).toBe("/urun/elbise");

    await tap(user, link);
    expect(menu()).toBeNull();

    await tap(user, link);
    await tap(user, screen.getByRole("button", { name: "Sepet" }));
    expect(menu()).toBeNull();

    await tap(user, link);
    await tap(user, screen.getByRole("link", { name: "Sipariş takibi" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/siparis-takip"));
    expect(menu()).toBeNull();
  });

  it("opens on keyboard focus, is tabbed into, and closes on Escape or tabbing past", async () => {
    const { user } = await open();
    const link = await icon("Giriş yap");

    await user.tab();
    expect(document.activeElement).toBe(link);
    expect(menu()).toBeTruthy();

    await user.tab();
    expect(menu()?.contains(document.activeElement)).toBe(true);
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(link);
    expect(menu()).toBeNull();

    await user.tab({ shift: true });
    await user.tab();
    for (let i = 0; i < 5; i++) await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Sepet" }));
    expect(menu()).toBeNull();
  });

  it("follows the link on Enter", async () => {
    const { router, user } = await open({ as: "customer" });
    await icon("Hesabım, Ayşe Yılmaz");
    await user.tab();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(router.state.location.pathname).toBe("/hesap"));
    expect(menu()).toBeNull();
  });

  it("opens nothing until it knows who is looking", async () => {
    serverFetch.mockImplementation(() => new Promise<Response>(() => {}));
    const { router, user } = await open();
    const link = screen.getByRole("link", { name: "Hesabım" });
    await user.hover(link);
    expect(menu()).toBeNull();
    await tap(user, link);
    expect(menu()).toBeNull();
    await waitFor(() => expect(router.state.location.pathname).toBe("/hesap"));
  });
});
