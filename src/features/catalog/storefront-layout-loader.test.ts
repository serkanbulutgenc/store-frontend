import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { storeApi } from "@/lib/api/clients";
import { Route } from "@/routes/_storefront/route";

vi.mock("@/lib/api/clients", () => ({ storeApi: { GET: vi.fn() } }));

const seller = { name: "Örnek Tekstil Ltd. Şti." };

/** The API behind the layout; `settings` is what asking for Store settings does. */
function api(settings: () => unknown) {
  vi.mocked(storeApi.GET).mockImplementation((async (path: string) => {
    if (path === "/api/store/menus") return { data: { header: [], footer: [] } };
    if (path === "/api/store/banners") return { data: { announcement: [] } };
    if (path === "/api/store/settings") return { data: settings() };
    throw new Error(`unexpected ${path}`);
  }) as never);
}

const load = () =>
  (Route.options.loader as (args: unknown) => Promise<{ seller?: unknown }>)({
    context: { queryClient: new QueryClient() },
  });

// A body, not an expression: a function returned from a hook is run as its cleanup.
beforeEach(() => {
  vi.mocked(storeApi.GET).mockReset();
});

describe("Storefront layout loader", () => {
  it("loads the seller's details for every page", async () => {
    api(() => ({ seller }));
    expect((await load()).seller).toEqual(seller);
  });

  it("still opens the shop when Store settings cannot be loaded", async () => {
    api(() => {
      throw new Error("settings are down");
    });
    expect((await load()).seller).toBeUndefined();
  });
});
