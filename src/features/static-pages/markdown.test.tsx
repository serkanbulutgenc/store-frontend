// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown, type PageKind } from "./markdown";

const dom = (source: string, page: PageKind = "static") => {
  const box = document.createElement("div");
  box.innerHTML = renderToStaticMarkup(<Markdown page={page} source={source} />);
  return box;
};
const tags = (box: HTMLElement) =>
  [...box.querySelectorAll("h1,h2,h3,h4,h5,h6")].map((h) => `${h.tagName} ${h.textContent}`);

const HEADINGS = "# Bir\n\n## İki\n\n### Üç\n\n#### Dört";

describe("page Markdown", () => {
  it("keeps a Static page's heading levels, its # being the page's h1", () => {
    expect(tags(dom(HEADINGS))).toEqual(["H1 Bir", "H2 İki", "H3 Üç", "H4 Dört"]);
  });

  it("turns a Campaign page's # and ## into h3, below its title", () => {
    expect(tags(dom(HEADINGS, "campaign"))).toEqual(["H3 Bir", "H3 İki", "H3 Üç", "H4 Dört"]);
  });

  describe.each(["static", "campaign"] as const)("on a %s page", (page) => {
    it("renders italic, bold, quotes, tables and images", () => {
      const out = dom(
        "*eğik* **kalın**\n\n> alıntı\n\n| A |\n| - |\n| 1 |\n\n![Elbise](/media/description/a.webp)",
        page,
      );
      expect(out.querySelector("em")?.textContent).toBe("eğik");
      expect(out.querySelector("strong")?.textContent).toBe("kalın");
      expect(out.querySelector("blockquote")?.textContent?.trim()).toBe("alıntı");
      expect(out.querySelector("td")?.textContent).toBe("1");
      expect(out.querySelector("img")?.getAttribute("alt")).toBe("Elbise");
    });

    // The returns text has "1. … 4." lines: without a list style the numbers would vanish.
    it("shows list numbers and bullets", () => {
      const out = dom("1. bir\n2. iki\n\n- madde", page);
      expect(out.querySelector("ol")?.className).toContain("list-decimal");
      expect(out.querySelector("ul")?.className).toContain("list-disc");
    });

    it("keeps the number a list starts at", () => {
      expect(dom("3. üç", page).querySelector("ol")?.getAttribute("start")).toBe("3");
    });

    it("keeps single line breaks", () => {
      expect(dom("bir\niki", page).querySelectorAll("br")).toHaveLength(1);
    });

    it("never renders raw HTML", () => {
      const out = dom('Merhaba <b onclick="x()">kalın</b>\n\n<script>alert(1)</script>', page);
      expect(out.querySelector("b,script,[onclick]")).toBeNull();
      expect(out.textContent).toContain("Merhaba");
    });

    it("follows the Description's link and image rules", () => {
      const out = dom(
        "[kötü](javascript:alert(1)) [başka](//evil.example) [iç](/iletisim) [dış](https://example.com) ![x](https://example.com/a.png)",
        page,
      );
      expect([...out.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual([
        "/iletisim",
        "https://example.com",
      ]);
      expect(out.querySelector("a[href^='https']")?.getAttribute("rel")).toBe("nofollow noopener");
      expect(out.textContent).toContain("kötü");
      expect(out.querySelector("img")).toBeNull();
    });
  });
});
