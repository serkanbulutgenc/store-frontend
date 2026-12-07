import { describe, expect, it } from "vitest";
import {
  changeText,
  defaultTicked,
  isTickable,
  matchesBody,
  type PlannedItem,
  runFinished,
  summariseRun,
  tickableCodes,
  toggleCode,
} from "./xml-import";

const item = (code: string, status: string): PlannedItem =>
  ({ code, title: code, status, reasons: [], variants: [] }) as unknown as PlannedItem;

describe("what can be ticked", () => {
  it("lets new, linked and update items be ticked, never unchanged or skipped ones", () => {
    expect(isTickable(item("a", "new"))).toBe(true);
    expect(isTickable(item("b", "linked"))).toBe(true);
    expect(isTickable(item("e", "update"))).toBe(true);
    expect(isTickable(item("c", "unchanged"))).toBe(false);
    expect(isTickable(item("d", "skipped"))).toBe(false);
  });

  it("ticks updates up front but leaves new items for the Owner to tick", () => {
    const items = [item("a", "new"), item("b", "update"), item("c", "linked"), item("d", "update")];
    expect(defaultTicked(items)).toEqual(new Set(["b", "d"]));
  });

  it("lists the codes that select-all would tick", () => {
    const items = [item("a", "new"), item("b", "skipped"), item("c", "linked")];
    expect(tickableCodes(items)).toEqual(["a", "c"]);
  });

  it("toggles one code without changing the set it was given", () => {
    const start = new Set(["a"]);
    expect([...toggleCode(start, "b")]).toEqual(["a", "b"]);
    expect([...toggleCode(start, "a")]).toEqual([]);
    expect([...start]).toEqual(["a"]);
  });
});

describe("saving matches", () => {
  const saved = {
    category_matches: { Old: { category: 1, product_class: null } },
    colour_matches: { Kırmızı: 5 },
    size_matches: { Medium: "M" },
  };

  it("adds the picks to what the source already has", () => {
    const body = matchesBody(saved, {
      categories: { New: { category: 2, product_class: 9 } },
      colours: { Mavi: 6 },
      sizes: { Large: "L" },
    });
    expect(body.category_matches).toEqual({
      Old: { category: 1, product_class: null },
      New: { category: 2, product_class: 9 },
    });
    expect(body.colour_matches).toEqual({ Kırmızı: 5, Mavi: 6 });
    expect(body.size_matches).toEqual({ Medium: "M", Large: "L" });
  });

  it("ignores a row where nothing was chosen yet", () => {
    const body = matchesBody(saved, {
      categories: { New: { category: null, product_class: 9 } },
      colours: { Mavi: null },
      sizes: { Large: null },
    });
    expect(body).toEqual(saved);
  });
});

describe("a change", () => {
  const change = (over: Record<string, unknown>) =>
    ({
      field: "cost_price",
      label: "Maliyet fiyatı",
      old: "199.90",
      new: "210.00",
      variant: null,
      ...over,
    }) as never;

  it("reads as label, old value and new value", () => {
    expect(changeText(change({}))).toBe("Maliyet fiyatı: 199.90 → 210.00");
  });

  it("names the variant for a stock change", () => {
    expect(changeText(change({ label: "Stok", old: "5", new: "8", variant: "P1-K-M" }))).toBe(
      "Stok (P1-K-M): 5 → 8",
    );
  });

  it("shows a dash when there was no value before", () => {
    expect(changeText(change({ old: null }))).toBe("Maliyet fiyatı: — → 210.00");
  });
});

describe("a run", () => {
  it("is finished once done, failed or stopped, not while queued or running", () => {
    expect(runFinished({ status: "done" })).toBe(true);
    expect(runFinished({ status: "failed" })).toBe(true);
    expect(runFinished({ status: "stopped" })).toBe(true);
    expect(runFinished({ status: "queued" })).toBe(false);
    expect(runFinished({ status: "running" })).toBe(false);
  });

  it("counts what happened to each ticked item", () => {
    const results = [
      { outcome: "created" },
      { outcome: "created" },
      { outcome: "linked" },
      { outcome: "failed" },
      { outcome: "skipped" },
    ] as { outcome: string }[];
    expect(summariseRun(results)).toEqual({ created: 2, linked: 1, failed: 1, skipped: 1 });
  });
});
