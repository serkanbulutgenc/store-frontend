// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { blockProblems, hasContentBlock, pageExcerpt } from "./blocks";
import { Markdown, type PageKind } from "./markdown";

const dom = (source: string, kind: PageKind = "static") => {
  const box = document.createElement("div");
  box.innerHTML = renderToStaticMarkup(<Markdown kind={kind} source={source} />);
  return box;
};
const button = (attrs: string, label = "Git") => `::button[${label}]{${attrs}}`;
const icon = (attrs: string, label = "Instagram") => `::icon-button[${label}]{${attrs}}`;

describe.each(["static", "campaign"] as const)("buttons on a %s page", (kind) => {
  it("are normal links, primary unless said otherwise", () => {
    const source = `${button('href="/kategori/yeni"')}\n${button('href="https://example.com" style="outline"')}`;
    const links = [...dom(source, kind).querySelectorAll("a")];
    expect(links.map((a) => a.getAttribute("href"))).toEqual([
      "/kategori/yeni",
      "https://example.com",
    ]);
    expect(links.map((a) => a.dataset.button)).toEqual(["primary", "outline"]);
    expect(links.map((a) => a.getAttribute("rel"))).toEqual([null, "nofollow noopener"]);
    expect(blockProblems(source)).toEqual([]);
  });
});

describe("button icons", () => {
  it.each([
    "arrow-right",
    "shopping-bag",
    "phone",
    "mail",
    "map-pin",
    "instagram",
    "whatsapp",
    "facebook",
  ])("%s is drawn, hidden from screen readers", (name) => {
    const source = button(`href="/x" icon="${name}"`);
    expect(dom(source).querySelector("a svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(dom(source).querySelector("a")?.textContent).toBe("Git");
    expect(blockProblems(source)).toEqual([]);
  });

  it("names an icon button by its label, which only screen readers get", () => {
    const source = icon('href="https://instagram.com/x" icon="instagram"');
    const a = dom(source).querySelector("a");
    expect(a?.querySelector(".sr-only")?.textContent).toBe("Instagram");
    expect(a?.querySelector("svg")).not.toBeNull();
    expect(a?.getAttribute("title")).toBe("Instagram");
    expect(blockProblems(source)).toEqual([]);
  });
});

describe("a row of buttons", () => {
  it.each(["\n", "\n\n"])("groups neighbours into one wrapping row", (between) => {
    const out = dom(
      [button("href=/a"), icon("href=/b icon=mail"), button("href=/c")].join(between),
    );
    const rows = out.querySelectorAll("[data-row]");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.querySelectorAll("a")).toHaveLength(3);
    expect(rows[0]?.className).toContain("flex-wrap");
  });

  it("ends at other text, and works inside a collapsible", () => {
    const source = `:::collapsible[S]\n${button("href=/a")}\n\nara\n\n${button("href=/b")}\n:::`;
    expect(dom(source).querySelectorAll("details [data-row]")).toHaveLength(2);
  });
});

describe.each([
  ["an unknown icon", button('href="/x" icon="yildiz"'), "/x", "“yildiz” adında bir simge yok"],
  ["an unknown style", button('href="/x" style="dev"'), "/x", "primary ya da outline"],
  ["an icon button's unknown icon", icon('href="/x" icon="yildiz"'), "/x", "simge yok"],
  ["an icon button with no icon", icon('href="/x"'), "/x", "simgesi eksik"],
  ["no address", button('icon="mail"'), null, "adresi eksik"],
  ["an unsafe address", button('href="javascript:alert(1)"'), null, "adresi"],
  ["another site in disguise", icon('href="//evil.example" icon="mail"'), null, "adresi"],
])("a mistake: %s", (_, source, href, warning) => {
  const label = source.slice(source.indexOf("[") + 1, source.indexOf("]"));

  it("keeps the text and is warned about", () => {
    const out = dom(source);
    expect(out.textContent).toBe(label);
    expect(out.querySelector(".sr-only")).toBeNull();
    expect(out.querySelector("a")?.getAttribute("href") ?? null).toBe(href);
    expect(blockProblems(source).join(" ")).toContain(warning);
  });
});

describe("a button with no label", () => {
  it.each(["::button{href=/x}", "::icon-button[]{href=/x icon=mail}"])("%s shows as typed", (s) => {
    expect(dom(s).textContent).toBe(s);
    expect(dom(s).querySelector("a")).toBeNull();
    expect(blockProblems(s).join(" ")).toContain("yazısı eksik");
  });
});

describe("buttons elsewhere", () => {
  const source = `${button("href=/a")}\n${icon("href=/b icon=mail")}`;

  it("are seen by the Required page rule", () => {
    expect(hasContentBlock(icon("href=/b icon=mail"))).toBe(true);
  });

  it("leave only their words in a summary", () => {
    expect(pageExcerpt(source)).toBe("Git Instagram");
  });
});

describe("easy slips", () => {
  it.each(["https://", "http://", "mailto:"])("treats a bare %s as no address", (href) => {
    const source = icon(`href="${href}" icon="mail"`);
    expect(dom(source).querySelector("a")).toBeNull();
    expect(dom(source).textContent).toBe("Instagram");
    expect(blockProblems(source).join(" ")).toContain("adresi eksik");
  });

  it("warns that a table cell cannot hold a button", () => {
    const source = "| A |\n| - |\n| ::button[Git]{href=/x} |";
    expect(dom(source).textContent).toContain("::button[Git]");
    expect(blockProblems(source).join(" ")).toContain("Tablo içinde");
  });

  it("warns that a tag in a label is not shown", () => {
    expect(blockProblems(button("href=/x", "<Yeni> sezon")).join(" ")).toContain("“<”");
    expect(blockProblems(button("href=/x", "\\<Yeni> sezon"))).toEqual([]);
    expect(dom(button("href=/x", "\\<Yeni> sezon")).textContent).toBe("<Yeni> sezon");
  });
});
