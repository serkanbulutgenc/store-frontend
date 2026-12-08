import { describe, expect, it } from "vitest";
import { TEMPLATE_CSV } from "./import/template";
import { NAV_GROUPS } from "./nav";

describe("Suppliers are gone from the Dashboard", () => {
  it("has no menu item for them", () => {
    expect(JSON.stringify(NAV_GROUPS)).not.toMatch(/supplier|Tedarik/i);
  });

  it("offers a stock template without a supplier column", () => {
    const [header, ...rows] = TEMPLATE_CSV.trim().split("\n");
    expect(header).not.toContain("supplier");
    const columns = header?.split(",").length ?? 0;
    for (const row of rows) expect(row.split(",")).toHaveLength(columns);
  });
});
