import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/env", () => ({
  getEnv: () => ({ API_INTERNAL_URL: "http://api:8000", SITE_URL: "https://aura.example" }),
}));

import { Route } from "@/routes/feeds/google[.]xml";

type Handler = (ctx: { request: Request }) => Promise<Response>;
const handler = (Route.options.server?.handlers as { GET: Handler } | undefined)?.GET as Handler;
const ask = () => handler({ request: new Request("http://web/feeds/google.xml") });

afterEach(() => vi.unstubAllGlobals());

describe("/feeds/google.xml", () => {
  it("serves the Product feed Django builds, on the public origin", async () => {
    const upstream = vi.fn(
      async (_url: URL, _init: RequestInit) =>
        new Response("<rss/>", { headers: { "content-type": "application/xml" } }),
    );
    vi.stubGlobal("fetch", upstream);

    const res = await ask();

    expect(String(upstream.mock.calls[0]?.[0])).toBe("http://api:8000/feeds/google.xml");
    expect(await res.text()).toBe("<rss/>");
    expect(res.headers.get("content-type")).toBe("application/xml");
    expect(res.headers.get("cache-control")).toBe("public, max-age=3600");
  });

  it("is not cached when the API is down or fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    const down = await ask();
    expect(down.status).toBe(502);
    expect(down.headers.get("cache-control")).toBe("no-store");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("boom", { status: 500 })),
    );
    const failed = await ask();
    expect(failed.status).toBe(500);
    expect(failed.headers.get("cache-control")).toBe("no-store");
  });
});
