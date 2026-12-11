import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { createRequestHandler } from "@tanstack/react-router/ssr/server";
import { describe, expect, it } from "vitest";
import { productSearchSchema } from "./product-search";

/** Opens an address as the server does, with the router's own parser and address rewriting. */
async function open(address: string) {
  const root = createRootRoute();
  const route = createRoute({
    getParentRoute: () => root,
    path: "/urun/$slug",
    validateSearch: productSearchSchema,
  });
  let size: string | undefined;
  const handle = createRequestHandler({
    request: new Request(`http://shop.test${address}`),
    createRouter: () => createRouter({ routeTree: root.addChildren([route]), isServer: true }),
  });
  const response = await handle(({ router }) => {
    const search = router.state.matches.at(-1)?.search as { size?: unknown };
    size = search.size === undefined ? undefined : String(search.size);
    return new Response();
  });
  return { status: response.status, location: response.headers.get("Location"), size };
}

describe("productSearchSchema", () => {
  it("reads the colour and size a Variant link carries", () => {
    expect(productSearchSchema.parse({ colour: "20", size: "Tek Ebat" })).toEqual({
      colour: 20,
      size: "Tek Ebat",
    });
  });

  it("takes a number that the router already parsed", () => {
    expect(productSearchSchema.parse({ colour: 20 }).colour).toBe(20);
  });

  it("treats anything unreadable as not given, never as an error", () => {
    for (const junk of [
      { colour: "abc" },
      { colour: "-3" },
      { colour: "1.5" },
      { colour: "0" },
      { colour: ["1", "2"] },
      { size: "" },
      { size: ["M", "L"] },
    ]) {
      const result = productSearchSchema.safeParse(junk);
      expect(result.success).toBe(true);
      expect(result.data?.colour).toBeUndefined();
      expect(result.data?.size).toBeUndefined();
    }
  });
});

describe("Option parameters", () => {
  it("reads one o<option id> parameter per Option, as numbers", () => {
    expect(productSearchSchema.parse({ o3: "11", o12: 44 })).toEqual({ o3: 11, o12: 44 });
  });

  it("drops what is not a positive whole number, and every other key", () => {
    expect(
      productSearchSchema.parse({ o3: "abc", o4: "-1", o5: "7", option: "9", o: "1", utm: "x" }),
    ).toEqual({ o5: 7 });
  });
});

describe("a Variant link opened on the server", () => {
  it("keeps Option parameters, without redirecting", async () => {
    expect(await open("/urun/elbise?o3=11&o4=15")).toMatchObject({ status: 200, location: null });
  });

  it("keeps a numbered size, without redirecting", async () => {
    expect(await open("/urun/elbise?colour=20&size=38")).toEqual({
      status: 200,
      location: null,
      size: "38",
    });
  });
});

describe("a Variant link with a size that is not a number", () => {
  it.each([
    ["M", "M"],
    ["75B", "75B"],
    ["Tek+Ebat", "Tek Ebat"],
  ])("keeps size=%s, without redirecting", async (written, size) => {
    expect(await open(`/urun/elbise?colour=20&size=${written}`)).toEqual({
      status: 200,
      location: null,
      size,
    });
  });
});
