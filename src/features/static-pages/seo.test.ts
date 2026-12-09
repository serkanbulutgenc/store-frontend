import { describe, expect, it } from "vitest";
import { staticPageHead } from "./seo";

const ORIGIN = "https://aura.example";

const head = (body: string) =>
  staticPageHead({ title: "Hakkımızda", slug: "hakkimizda", body }, ORIGIN);

const description = (body: string) =>
  head(body).meta.find((m) => m.name === "description")?.content;

describe("a Static page's head", () => {
  it("has its title and its own address as canonical", () => {
    expect(head("Metin.").meta).toContainEqual({ title: "Hakkımızda | Auraa Giyim" });
    expect(head("Metin.").links).toEqual([{ rel: "canonical", href: `${ORIGIN}/hakkimizda` }]);
  });

  it("describes the page with its text as plain words", () => {
    expect(description("Kumaşlarımız **yerli** üretimdir.")).toBe("Kumaşlarımız yerli üretimdir.");
  });

  it("leaves out a heading the text opens with, which only repeats the title", () => {
    expect(description("# Hakkımızda\n\nBiz kimiz.\n\n## Mağaza\n\nAdres.")).toBe(
      "Biz kimiz. Mağaza Adres.",
    );
  });

  it("falls back to the title when there is no text to quote", () => {
    expect(description("# Hakkımızda")).toBe("Hakkımızda - Auraa Giyim");
  });

  it("carries the same words in a link preview", () => {
    expect(head("Biz kimiz.").meta).toEqual(
      expect.arrayContaining([
        { property: "og:title", content: "Hakkımızda | Auraa Giyim" },
        { property: "og:description", content: "Biz kimiz." },
        { property: "og:url", content: `${ORIGIN}/hakkimizda` },
      ]),
    );
  });
});
