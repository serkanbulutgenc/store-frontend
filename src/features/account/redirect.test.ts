import { describe, expect, it } from "vitest";
import { returnPath, safeRedirect } from "./redirect";

describe("safeRedirect", () => {
  it("keeps a local path", () => expect(safeRedirect("/hesap/adresler")).toBe("/hesap/adresler"));
  it("falls back when empty", () => expect(safeRedirect(undefined)).toBe("/hesap"));
  it.each(["//evil.com", "https://evil.com", "/\\evil.com", "hesap"])("rejects %s", (v) =>
    expect(safeRedirect(v)).toBe("/hesap"),
  );
});

describe("safeRedirect control characters", () => {
  it("rejects a tab that browsers strip", () =>
    expect(safeRedirect("/\t/evil.com")).toBe("/hesap"));
});

describe("returnPath", () => {
  const at = (pathname: string, search: object = {}) =>
    returnPath({ pathname, search, href: `${pathname}?q=1` });
  it("returns to the current page", () =>
    expect(at("/hesap/siparisler")).toBe("/hesap/siparisler?q=1"));
  it.each([
    "/hesap/giris",
    "/hesap/kayit",
    "/hesap/sifre-sifirla/abc",
    "/hesap/eposta-dogrula/abc",
  ])("never returns to %s", (path) => expect(at(path)).toBeUndefined());
  it("passes on an auth page's own target", () =>
    expect(at("/hesap/giris", { redirect: "/sepet" })).toBe("/sepet"));
});
