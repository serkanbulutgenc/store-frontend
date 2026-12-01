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
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountMenu } from "@/features/account/components/account-menu";
import { BasketPreview } from "@/features/basket/components/basket-preview";

// The one fake: the network, below the API client and the allauth calls.
const { serverFetch } = vi.hoisted(() => ({
  serverFetch: vi.fn<(req: Request) => Promise<Response>>(),
}));
vi.mock("@/lib/api/server-fetch", () => ({ serverFetch }));
serverFetch.mockImplementation(async (req) =>
  req.url.endsWith("/api/store/basket")
    ? Response.json({
        lines: [],
        subtotal: "0.00",
        item_count: 0,
        has_problems: false,
        campaigns: [],
        voucher: null,
      })
    : Response.json({}, { status: 401 }),
);

afterEach(cleanup);

/** The header's two popovers side by side, as it holds them. */
async function open() {
  const root = createRootRoute({
    component: () => (
      <>
        <AccountMenu />
        <BasketPreview />
        <Outlet />
      </>
    ),
  });
  const router = createRouter({
    routeTree: root.addChildren(
      ["/", "/sepet", "/hesap/giris"].map((path) =>
        createRoute({ getParentRoute: () => root, path }),
      ),
    ),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return {
    user: userEvent.setup(),
    account: await screen.findByRole("link", { name: "Giriş yap", expanded: false }),
    basket: await screen.findByRole("link", { name: "Sepet", expanded: false }),
  };
}

const menu = () => screen.queryByRole("navigation", { name: "Hesap menüsü" });
const preview = () => screen.queryByRole("region", { name: "Sepet önizlemesi" });

describe("header popovers", () => {
  it("closes the one opened by keyboard when the mouse opens the other", async () => {
    const { user, basket } = await open();
    await user.tab();
    expect(menu()).toBeTruthy();

    await user.hover(basket);

    expect(preview()).toBeTruthy();
    expect(menu()).toBeNull();
  });

  it("closes the one under the mouse when the keyboard opens the other", async () => {
    const { user, basket } = await open();
    await user.hover(basket);
    expect(preview()).toBeTruthy();

    await user.tab();

    expect(menu()).toBeTruthy();
    expect(preview()).toBeNull();
  });
});
