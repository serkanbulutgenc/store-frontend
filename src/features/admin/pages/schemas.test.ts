import { describe, expect, it } from "vitest";
import { hasText, isUnchanged, pageFormSchema, RESERVED_SLUGS, slugFormSchema } from "./schemas";

describe("page form", () => {
  it("needs a title, but a draft may have no text yet", () => {
    expect(pageFormSchema.safeParse({ title: " ", body: "x" }).success).toBe(false);
    expect(pageFormSchema.safeParse({ title: "t", body: "" }).success).toBe(true);
    expect(pageFormSchema.safeParse({ title: "t", body: "x" }).success).toBe(true);
  });

  it("needs text to go live", () => {
    expect(hasText({ body: " \n" })).toBe(false);
    expect(hasText({ body: "x" })).toBe(true);
  });

  it("sees surrounding whitespace as no change, like the API", () => {
    const saved = { title: "Başlık", body: "Metin\n" };
    expect(isUnchanged({ title: " Başlık ", body: "Metin" }, saved)).toBe(true);
    expect(isUnchanged({ title: "Başlık", body: "Metin 2" }, saved)).toBe(false);
  });
});

describe("address form", () => {
  const ok = (slug: string) => slugFormSchema.safeParse({ slug }).success;

  it("takes lowercase letters, digits and single hyphens", () => {
    expect(ok("beden-rehberi")).toBe(true);
    expect(ok("Beden")).toBe(false);
    expect(ok("a--b")).toBe(false);
    expect(ok("a b")).toBe(false);
  });

  it("may be empty, which asks for an address made from the title", () => {
    expect(ok("")).toBe(true);
    expect(ok("  ")).toBe(true);
  });

  it("is at most 100 characters", () => {
    expect(ok("a".repeat(100))).toBe(true);
    expect(ok("a".repeat(101))).toBe(false);
  });

  it("refuses every address the Storefront uses", () => {
    expect(RESERVED_SLUGS).toEqual(expect.arrayContaining(["sepet", "odeme", "yasal", "admin"]));
    for (const slug of RESERVED_SLUGS) expect(ok(slug), slug).toBe(false);
  });
});
