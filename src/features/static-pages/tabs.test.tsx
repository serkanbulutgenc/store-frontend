// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { blockProblems, hasContentBlock, pageExcerpt } from "./blocks";
import { Markdown } from "./markdown";

afterEach(cleanup);

const dom = (source: string) => {
  const box = document.createElement("div");
  box.innerHTML = renderToStaticMarkup(<Markdown kind="static" source={source} />);
  return box;
};

const TABS =
  ":::::tabs\n::::tab[Kargo]\n**2-3** iş günü.\n::::\n::::tab[İade]\n14 gün.\n::::\n:::::";

const tab = (name: string) => screen.getByRole("tab", { name });
const panelOf = (name: string) =>
  document.getElementById(tab(name).getAttribute("aria-controls") ?? "") as HTMLElement;
const selected = () =>
  screen.getAllByRole("tab").map((t) => t.getAttribute("aria-selected") === "true");

describe("tabs in the server HTML", () => {
  it("holds every panel, showing only the first", () => {
    const out = dom(TABS);
    const panels = [...out.querySelectorAll("[role=tabpanel]")];
    expect(panels.map((p) => p.textContent?.trim())).toEqual(["2-3 iş günü.", "14 gün."]);
    expect(panels.map((p) => p.hasAttribute("hidden"))).toEqual([false, true]);
    expect([...out.querySelectorAll("[role=tab]")].map((t) => t.textContent)).toEqual([
      "Kargo",
      "İade",
    ]);
    expect(panels[0]?.querySelector("strong")?.textContent).toBe("2-3");
  });

  it("accepts the shorter fences too", () => {
    const source = "::::tabs\n:::tab[A]\nbir\n:::\n:::tab[B]\niki\n:::\n::::";
    expect(dom(source).querySelectorAll("[role=tabpanel]")).toHaveLength(2);
    expect(blockProblems(source)).toEqual([]);
  });

  it("holds a collapsible and a callout inside a tab", () => {
    const source =
      ':::::tabs\n::::tab[A]\n:::collapsible[Soru]\nYanıt\n:::\n\n:::callout{type="info"}\nNot\n:::\n::::\n:::::';
    const panel = dom(source).querySelector("[role=tabpanel]");
    expect(panel?.querySelector("details summary")?.textContent).toBe("Soru");
    expect(panel?.querySelector("[role=note]")?.textContent?.trim()).toBe("Not");
    expect(blockProblems(source)).toEqual([]);
  });
});

describe("switching tabs", () => {
  it("is named by its tab and switches on click", async () => {
    render(<Markdown kind="static" source={TABS} />);
    expect(screen.getByRole("tabpanel", { name: "Kargo" }).textContent).toContain("iş günü");
    await userEvent.click(tab("İade"));
    expect(selected()).toEqual([false, true]);
    expect(panelOf("İade").hasAttribute("hidden")).toBe(false);
    expect(panelOf("Kargo").getAttribute("hidden")).toBe("until-found");
  });

  it("moves with the arrow, Home and End keys, with one tab stop", async () => {
    render(<Markdown kind="static" source={TABS} />);
    await userEvent.tab();
    expect(document.activeElement).toBe(tab("Kargo"));
    for (const [key, name] of [
      ["{ArrowRight}", "İade"],
      ["{ArrowRight}", "Kargo"],
      ["{ArrowLeft}", "İade"],
      ["{Home}", "Kargo"],
      ["{End}", "İade"],
    ] as const) {
      await userEvent.keyboard(key);
      expect(document.activeElement).toBe(tab(name));
      expect(tab(name).getAttribute("aria-selected")).toBe("true");
    }
    await userEvent.tab();
    expect(document.activeElement).toBe(panelOf("İade"));
  });

  it("opens the tab holding text the browser found", async () => {
    render(<Markdown kind="static" source={TABS} />);
    const { act } = await import("react");
    act(() => {
      panelOf("İade").dispatchEvent(new Event("beforematch", { bubbles: true }));
    });
    expect(selected()).toEqual([false, true]);
  });
});

describe.each([
  ["no tabs inside", ":::::tabs\niç metin\n:::::"],
  ["text beside the tabs", ":::::tabs\niç metin\n\n::::tab[A]\nx\n::::\n:::::"],
  ["a tab with no title", ":::::tabs\n::::tab\niç metin\n::::\n:::::"],
  ["a tab never closed", "::::tabs\n:::tab[A]\niç metin\n::::"],
  ["tabs never closed", ":::::tabs\n::::tab[A]\niç metin\n::::"],
  ["outer fences no longer than the inner", ":::tabs\n:::tab[A]\niç metin\n:::\n:::"],
  [
    "fences too short for the block inside",
    "::::tabs\n:::tab[A]\n:::collapsible[S]\niç metin\n:::\nsonrası\n:::\n::::",
  ],
  ["a tab on its own", ":::tab[A]\niç metin\n:::"],
])("broken tabs: %s", (_, source) => {
  it("shows the text plainly and is warned about", () => {
    const out = dom(source);
    expect(out.querySelector("[role=tablist],[role=tabpanel]")).toBeNull();
    expect(out.textContent).toContain("iç metin");
    expect(blockProblems(source)).not.toEqual([]);
  });
});

describe("nested tabs", () => {
  const inner = "::::tabs\n:::tab[İç]\niç metin\n:::\n::::";

  it.each([
    ["in a tab", `:::::::tabs\n::::::tab[Dış]\n${inner}\n::::::\n:::::::`],
    [
      "in a collapsible in a tab",
      `::::::::tabs\n:::::::tab[Dış]\n::::::collapsible[S]\n${inner}\n::::::\n:::::::\n::::::::`,
    ],
  ])("%s keep the outer tabs, show the inner text and are warned about", (_, source) => {
    const out = dom(source);
    expect([...out.querySelectorAll("[role=tab]")].map((t) => t.textContent)).toEqual(["Dış"]);
    expect(out.textContent).toContain("İç");
    expect(out.textContent).toContain("iç metin");
    expect(blockProblems(source)).toContain("Sekmeler iç içe olamaz.");
  });
});

describe("tabs elsewhere", () => {
  it("are seen by the Required page rule", () => {
    expect(hasContentBlock(TABS)).toBe(true);
  });

  it("leave only their words in a summary", () => {
    expect(pageExcerpt(TABS)).toBe("Kargo 2-3 iş günü. İade 14 gün.");
  });
});

const beside = (block: string) => `:::::tabs\n::::tab[A]\nbir\n::::\n${block}\n:::::`;

describe.each([
  ["a collapsible", beside(":::collapsible[Soru]\niç metin\n:::"), "yalnızca sekme"],
  ["a callout alone", ":::::tabs\n:::callout{type=info}\niç metin\n:::\n:::::", "yalnızca sekme"],
  ["an unknown block", beside(":::foo\niç metin\n:::"), "“foo” adında bir blok yok"],
  ["an unknown one-line block", beside("::video[iç metin]"), "“::video” adında bir blok yok"],
  ["more tabs", beside("::::tabs\n:::tab[B]\niç metin\n:::\n::::"), "iç içe olamaz"],
])("%s directly inside tabs", (_, source, warning) => {
  it("is not taken for a tab: the text shows and the warning names the problem", () => {
    const out = dom(source);
    expect(out.querySelector("[role=tablist],[role=tabpanel]")).toBeNull();
    expect(out.textContent).toContain("iç metin");
    expect(blockProblems(source).join(" ")).toContain(warning);
  });
});

it("shows a tab when an edit removes the one that was open", async () => {
  const view = render(<Markdown kind="static" source={TABS} />);
  await userEvent.click(tab("İade"));
  view.rerender(
    <Markdown kind="static" source={":::::tabs\n::::tab[Kargo]\nbir\n::::\n:::::"} />,
  );
  expect(selected()).toEqual([true]);
  expect(panelOf("Kargo").hasAttribute("hidden")).toBe(false);
});
