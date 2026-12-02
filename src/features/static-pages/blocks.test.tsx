// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { blockProblems, hasContentBlock, pageExcerpt } from "./blocks";
import { Markdown } from "./markdown";

const dom = (source: string) => {
  const box = document.createElement("div");
  box.innerHTML = renderToStaticMarkup(<Markdown kind="static" source={source} />);
  return box;
};

const COLLAPSIBLE = ":::collapsible[Kargo ne zaman gelir?]\n**2-3** iş günü.\n\n- hafta içi\n:::";

describe("collapsible", () => {
  it("is a closed native details with its title and hidden Markdown in the HTML", () => {
    const details = dom(COLLAPSIBLE).querySelector("details");
    expect(details?.open).toBe(false);
    expect(details?.querySelector("summary")?.textContent).toBe("Kargo ne zaman gelir?");
    expect(details?.querySelector("strong")?.textContent).toBe("2-3");
    expect(details?.querySelector("li")?.textContent).toBe("hafta içi");
  });
});

describe("a leading byte-order mark", () => {
  it("does not break the block after it", () => {
    const source = `\uFEFF${COLLAPSIBLE}`;
    expect(dom(source).querySelector("details summary")?.textContent).toBe("Kargo ne zaman gelir?");
    expect(blockProblems(source)).toEqual([]);
    expect(hasContentBlock(source)).toBe(true);
  });
});

describe("callout", () => {
  it.each([
    ["info", "Bilgi"],
    ["warning", "Uyarı"],
  ])("%s is a labelled note holding Markdown", (type, label) => {
    const note = dom(`:::callout{type="${type}"}\n*Gecikme* olabilir.\n:::`).querySelector(
      "[role=note]",
    );
    expect(note?.getAttribute("aria-label")).toBe(label);
    expect(note?.getAttribute("data-type")).toBe(type);
    expect(note?.querySelector("em")?.textContent).toBe("Gecikme");
  });

  it("may hold a collapsible, with a longer fence outside", () => {
    const out = dom("::::callout{type=info}\n:::collapsible[Soru]\nYanıt\n:::\n::::");
    expect(out.querySelector("[role=note] details summary")?.textContent).toBe("Soru");
  });
});

describe.each([
  ["an unknown name", ":::kutu\niç metin\n:::"],
  ["a collapsible with no title", ":::collapsible\niç metin\n:::"],
  ["a callout with no type", ":::callout\niç metin\n:::"],
  ["a callout of another type", ":::callout{type=danger}\niç metin\n:::"],
  ["a block never closed", ":::collapsible[Soru]\niç metin\n\nsonrası"],
  ["a collapsible written as one line", "::collapsible[iç metin]"],
  ["a line that is not block syntax after all", ":::collapsible Soru\niç metin"],
  ["a stray closing line", "iç metin\n\n:::"],
  [
    "an outer block whose only closer ends the inner one",
    ":::collapsible[A]\n::::callout{type=info}\niç metin\n::::",
  ],
  ["a closer indented too far to count", ":::collapsible[A]\niç metin\n\n    :::"],
  ["an empty title", ":::collapsible[ ]\niç metin\n:::"],
  ["a title with no words", ":::collapsible[![](/media/a.png)]\niç metin\n:::"],
])("a broken block: %s", (_, source) => {
  it("shows its text plainly and is warned about", () => {
    const out = dom(source);
    expect(out.querySelector("details,[role=note]")).toBeNull();
    expect(out.textContent).toContain("iç metin");
    expect(blockProblems(source)).not.toEqual([]);
  });
});

describe("ordinary text", () => {
  const text = "Saat 09:00, Not:abc ve :abc[x]{y} E-posta:info@example.com";

  it("keeps every colon", () => {
    expect(dom(text).textContent).toBe(text);
    expect(pageExcerpt(text)).toBe(text);
    expect(blockProblems(text)).toEqual([]);
    expect(hasContentBlock(text)).toBe(false);
  });

  it("has no warnings for good blocks", () => {
    expect(blockProblems(`${COLLAPSIBLE}\n\n:::callout{type=info}\nx\n:::`)).toEqual([]);
  });

  it("finds a block inside a quote or list, as the server does", () => {
    expect(hasContentBlock("> :::collapsible[S]")).toBe(true);
    expect(hasContentBlock("- ::button[Git]{href=/}")).toBe(true);
  });
});

describe("pageExcerpt", () => {
  it("keeps the words and drops block and Markdown syntax", () => {
    const md = `**Yaz**\n\n${COLLAPSIBLE}\n\n:::callout{type="warning"}\nGecikme.\n:::\n\n::button[Git]{href=/x}`;
    expect(pageExcerpt(md)).toBe("Yaz Kargo ne zaman gelir? 2-3 iş günü. hafta içi Gecikme. Git");
  });
});
