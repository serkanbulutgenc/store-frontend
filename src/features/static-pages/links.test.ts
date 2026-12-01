import { describe, expect, it } from "vitest";
import { requiredPagePath } from "./links";

const row = (page: string, slug: string) => ({ page, slug, title: page, version: 1 });
const pages = [row("privacy_notice", "gizlilik"), row("returns_withdrawal", "iade")];

describe("requiredPagePath", () => {
  it("is the current URL of the page with that key", () => {
    expect(requiredPagePath(pages, "returns_withdrawal")).toBe("/iade");
  });
  it("is null for a page the list does not have, or before the list has loaded", () => {
    expect(requiredPagePath(pages, "distance_sales_contract")).toBeNull();
    expect(requiredPagePath(undefined, "privacy_notice")).toBeNull();
  });
});
