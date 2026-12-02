// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { MarkdownField } from "./markdown-field";

afterEach(cleanup);

describe("MarkdownField preview", () => {
  it.each([
    ["static", "H1"],
    ["campaign", "H3"],
  ] as const)("shows a %s page as the Storefront will", async (page, tag) => {
    render(<MarkdownField page={page} id="t" value="# Başlık" onChange={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "Önizleme" }));
    expect(screen.getByText("Başlık").tagName).toBe(tag);
  });
});
