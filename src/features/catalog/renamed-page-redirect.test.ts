import { QueryClient } from "@tanstack/react-query";
import { isRedirect } from "@tanstack/react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { storeApi } from "@/lib/api/clients";
import { Route as CollectionRoute } from "@/routes/_storefront/collections/$slug";
import { Route as CampaignPageRoute } from "@/routes/_storefront/kampanyalar/$slug";

vi.mock("@/lib/api/clients", () => ({ storeApi: { GET: vi.fn() } }));

type Loader = (args: unknown) => Promise<unknown>;

const open = (route: { options: { loader?: unknown } }, slug: string) =>
  (route.options.loader as Loader)({
    context: { queryClient: new QueryClient() },
    params: { slug },
  });

beforeEach(() => {
  // The API answers an old address with the page under its current one.
  vi.mocked(storeApi.GET).mockReset();
  vi.mocked(storeApi.GET).mockResolvedValue({ data: { slug: "yeni-ad" } } as never);
});

describe.each([
  ["Collection", CollectionRoute, "/collections/$slug"],
  ["Campaign page", CampaignPageRoute, "/kampanyalar/$slug"],
])("a renamed %s", (_, route, to) => {
  it("answers its old address with a 301 to the current one", async () => {
    const thrown = await open(route, "eski-ad").then(
      () => null,
      (error: unknown) => error,
    );

    expect(isRedirect(thrown)).toBe(true);
    expect((thrown as { options: unknown }).options).toMatchObject({
      to,
      params: { slug: "yeni-ad" },
      statusCode: 301,
    });
  });

  it("opens at its current address", async () => {
    await expect(open(route, "yeni-ad")).resolves.toBeDefined();
  });
});
