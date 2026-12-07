import { describe, expect, it } from "vitest";
import {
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
  it("lets new and linked items be ticked, never known or skipped ones", () => {
    expect(isTickable(item("a", "new"))).toBe(true);
    expect(isTickable(item("b", "linked"))).toBe(true);
    expect(isTickable(item("c", "known"))).toBe(false);
    expect(isTickable(item("d", "skipped"))).toBe(false);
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

describe("a run", () => {
  it("is finished once done or failed, not while queued or running", () => {
    expect(runFinished({ status: "done" })).toBe(true);
    expect(runFinished({ status: "failed" })).toBe(true);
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
