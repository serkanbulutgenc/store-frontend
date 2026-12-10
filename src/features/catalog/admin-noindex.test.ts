import { describe, expect, it } from "vitest";
import { Route } from "@/routes/admin/route";

describe("the Dashboard's pages", () => {
  it("are all noindex, from the route above every one of them", () => {
    const head = (Route.options.head as () => { meta: unknown[] })();
    expect(head.meta).toContainEqual({ name: "robots", content: "noindex" });
  });
});
