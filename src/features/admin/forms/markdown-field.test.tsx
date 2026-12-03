// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import type { PageKind } from "@/features/static-pages/markdown";
import { MarkdownField } from "./markdown-field";

afterEach(cleanup);

function Editor({
  kind = "static",
  initial = "",
  disabled,
  noBlocks,
}: {
  kind?: PageKind;
  initial?: string;
  disabled?: boolean;
  noBlocks?: boolean;
}) {
  const [value, setValue] = useState(initial);
  return (
    <MarkdownField
      kind={kind}
      id="t"
      value={value}
      disabled={disabled}
      noBlocks={noBlocks}
      onChange={(e) => setValue(e.target.value)}
    />
  );
}

const box = () => screen.getByRole<HTMLTextAreaElement>("textbox");
const button = (name: string) => screen.getByRole("button", { name });
const select = (start: number, end: number) => box().setSelectionRange(start, end);

describe("MarkdownField toolbar", () => {
  it("wraps the selection, keeps it selected, and unwraps it on a second press", async () => {
    render(<Editor initial="a pamuk b" />);
    select(2, 7);
    await userEvent.click(button("Kalın (Ctrl+B)"));
    expect(box().value).toBe("a **pamuk** b");
    expect([box().selectionStart, box().selectionEnd]).toEqual([4, 9]);
    await userEvent.click(button("Kalın (Ctrl+B)"));
    expect(box().value).toBe("a pamuk b");
  });

  it.each([
    ["İtalik (Ctrl+I)", "*metin*"],
    ["Madde listesi", "- metin"],
    ["Numaralı liste", "1. metin"],
    ["Alıntı", "> metin"],
    ["Bağlantı", "[metin](https://)"],
  ])("%s changes the selected text", async (name, result) => {
    render(<Editor initial="metin" />);
    select(0, 5);
    await userEvent.click(button(name));
    expect(box().value).toBe(result);
  });

  it("inserts a table", async () => {
    render(<Editor />);
    await userEvent.click(button("Tablo"));
    expect(box().value).toContain("| --- | --- |");
  });

  it.each([
    ["static", "Sayfa başlığı", "# metin"],
    ["static", "Bölüm başlığı", "## metin"],
    ["campaign", "Bölüm başlığı", "### metin"],
  ] as const)("on a %s page, %s gives %s", async (kind, name, result) => {
    render(<Editor kind={kind} initial="metin" />);
    await userEvent.click(button(name));
    expect(box().value).toBe(result);
  });

  it("offers no page title on a Campaign page, which has its own", () => {
    render(<Editor kind="campaign" />);
    expect(screen.queryByRole("button", { name: "Sayfa başlığı" })).toBeNull();
  });

  it.each([
    ["{Control>}b{/Control}", "**metin**"],
    ["{Control>}i{/Control}", "*metin*"],
    ["{Meta>}b{/Meta}", "**metin**"],
  ])("formats on %s", async (keys, result) => {
    render(<Editor initial="metin" />);
    await userEvent.click(box());
    select(0, 5);
    await userEvent.keyboard(keys);
    expect(box().value).toBe(result);
  });

  it("keeps the caret where it is when typing after a button that changed nothing", async () => {
    render(<Editor />);
    await userEvent.click(button("Madde listesi"));
    await userEvent.type(box(), "ab");
    expect(box().value).toBe("ab");
  });

  it("cannot change a read-only editor", async () => {
    render(<Editor initial="metin" disabled />);
    for (const b of screen.getByRole("toolbar").querySelectorAll("button")) {
      expect(b.disabled).toBe(true);
    }
    await userEvent.click(button("Kalın (Ctrl+B)"));
    expect(box().value).toBe("metin");
  });

  it("disables the tools while previewing", async () => {
    render(<Editor initial="metin" />);
    await userEvent.click(button("Önizleme"));
    expect((button("Kalın (Ctrl+B)") as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("MarkdownField blocks", () => {
  it.each([
    ["Sekmeler", ":::::tabs"],
    ["Açılır bölüm", ":::collapsible[Soru başlığı]"],
    ["Bilgi kutusu", ':::callout{type="info"}'],
    ["Uyarı kutusu", ':::callout{type="warning"}'],
  ])("Blok ekle inserts %s", async (item, opening) => {
    render(<Editor />);
    await userEvent.click(button("Blok ekle"));
    await userEvent.click(screen.getByRole("menuitem", { name: item }));
    expect(box().value.split("\n")[0]).toBe(opening);
  });

  it.each([
    ["Düğme", "Simgesiz", '::button[Düğme yazısı]{href="/" style="primary"}'],
    [
      "Çerçeveli düğme",
      "Ok",
      '::button[Düğme yazısı]{href="/" style="outline" icon="arrow-right"}',
    ],
    ["Simge düğmesi", "Instagram", '::icon-button[Instagram]{href="https://" icon="instagram"}'],
  ])("Blok ekle inserts %s with the picked icon", async (menu, item, line) => {
    render(<Editor />);
    await userEvent.click(button("Blok ekle"));
    await userEvent.click(screen.getByRole("menuitem", { name: menu }));
    await userEvent.click(await screen.findByRole("menuitem", { name: item }));
    expect(box().value).toBe(line);
    // An icon button's address is still to be typed, and says so.
    expect(screen.queryByRole("status") !== null).toBe(menu === "Simge düğmesi");
  });

  it("makes the selected text a button's label", async () => {
    render(<Editor initial={"<Yeni> [sezon]\nburada"} />);
    select(0, box().value.length);
    await userEvent.click(button("Blok ekle"));
    await userEvent.click(screen.getByRole("menuitem", { name: "Düğme" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Simgesiz" }));
    expect(screen.queryByRole("status")).toBeNull();
    await userEvent.click(button("Önizleme"));
    expect(screen.getByRole("link").textContent).toBe("<Yeni> [sezon] burada");
  });

  it("makes the selected text the first tab, ready to take a block", async () => {
    render(<Editor initial="metin" />);
    select(0, 5);
    await userEvent.click(button("Blok ekle"));
    await userEvent.click(screen.getByRole("menuitem", { name: "Sekmeler" }));
    expect(box().value).toContain("::::tab[Sekme 1]\nmetin\n::::");
    const at = box().value.indexOf("metin");
    select(at, at + 5);
    await userEvent.click(button("Blok ekle"));
    await userEvent.click(screen.getByRole("menuitem", { name: "Açılır bölüm" }));
    expect(screen.queryByRole("status")).toBeNull();
    await userEvent.click(button("Önizleme"));
    expect(screen.getByRole("tabpanel").querySelector("details")?.textContent).toContain("metin");
  });

  it("warns about broken tabs, and about tabs on a Required page", () => {
    render(<Editor initial={":::::tabs\nx\n:::::"} />);
    expect(screen.getByRole("status").textContent).toContain("yalnızca sekme");
    cleanup();
    render(<Editor noBlocks initial={":::::tabs\n::::tab[A]\nx\n::::\n:::::"} />);
    expect(screen.getByRole("status").textContent).toContain("Zorunlu sayfada blok");
  });

  it("cannot add a block to a read-only editor", () => {
    render(<Editor disabled />);
    expect((button("Blok ekle") as HTMLButtonElement).disabled).toBe(true);
  });

  it("warns about a broken block, and not about a good one", async () => {
    render(<Editor initial={":::kutu\nx\n:::"} />);
    expect(screen.getByRole("status").textContent).toContain("“kutu” adında bir blok yok");
    await userEvent.clear(box());
    await userEvent.type(box(), "Not:abc");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("has no block menu on a Required page, and warns about a pasted block", () => {
    render(<Editor noBlocks initial={":::collapsible[S]\nx\n:::"} />);
    expect(screen.queryByRole("button", { name: "Blok ekle" })).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("Zorunlu sayfada blok");
  });
});

describe("MarkdownField preview", () => {
  it.each([
    ["static", "H1"],
    ["campaign", "H3"],
  ] as const)("shows a %s page as the Storefront will", async (page, tag) => {
    render(<Editor kind={page} initial="# Başlık" />);
    await userEvent.click(button("Önizleme"));
    expect(screen.getByText("Başlık").tagName).toBe(tag);
  });
});
