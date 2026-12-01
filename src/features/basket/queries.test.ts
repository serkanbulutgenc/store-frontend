import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { basketQuery } from "./queries";

// The one fake: the network, below the API client.
const { serverFetch } = vi.hoisted(() => ({
  serverFetch: vi.fn<(req: Request) => Promise<Response>>(),
}));
vi.mock("@/lib/api/server-fetch", () => ({ serverFetch }));

const refuse = (code: string, message: string) =>
  serverFetch.mockResolvedValue(Response.json({ code, message }, { status: 403 }));

const load = () => new QueryClient().fetchQuery(basketQuery);

describe("basketQuery", () => {
  it("is an empty Basket for Staff and Owner, whom the store API refuses", async () => {
    refuse("dashboard_user", "Panel kullanıcıları mağaza hesabı kullanamaz.");

    await expect(load()).resolves.toEqual({
      lines: [],
      item_count: 0,
      subtotal: "0.00",
      has_problems: false,
      campaigns: [],
      voucher: null,
    });
  });

  it("still fails on any other refusal", async () => {
    refuse("csrf_failed", "Oturumunuz doğrulanamadı. Sayfayı yenileyip tekrar deneyin.");

    await expect(load()).rejects.toMatchObject({ status: 403, code: "csrf_failed" });
  });
});
