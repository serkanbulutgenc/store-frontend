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
}: {
  kind?: PageKind;
  initial?: string;
  disabled?: boolean;
}) {
  const [value, setValue] = useState(initial);
  return (
    <MarkdownField
      kind={kind}
      id="t"
      value={value}
      disabled={disabled}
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
