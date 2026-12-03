// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { DiffTable, QueueTable } from "./approval-parts";

const item = (over: object = {}) => ({
  type: "collection",
  label: "Koleksiyon",
  id: 1,
  title: "Yaz koleksiyonu",
  is_change: false,
  submitted_by: { id: 7, name: "Ayşe" },
  submitted_at: "2026-11-23T09:00:00Z",
  ...over,
});

describe("QueueTable", () => {
  it("says so when nothing waits", () => {
    expect(renderToString(<QueueTable items={[]} onReview={() => {}} />)).toContain(
      "Onay bekleyen bir şey yok.",
    );
  });

  it("lists each item with its kind, who sent it, and a review button named after it", () => {
    const out = renderToString(
      <QueueTable
        items={[item(), item({ id: 2, title: "Kış", is_change: true, submitted_by: null })]}
        onReview={() => {}}
      />,
    );
    expect(out).toContain("Yaz koleksiyonu");
    expect(out).toContain("Ayşe");
    expect(out).toContain("Yeni");
    expect(out).toContain("Değişiklik");
    expect(out).toContain('aria-label="Yaz koleksiyonu incele"');
    expect(out).toContain('aria-label="Kış incele"');
  });
});

describe("DiffTable", () => {
  const fields = [
    { field: "title", live: "Yaz", pending: "Yaz", changed: false },
    { field: "body", live: "ilk", pending: "değişti", changed: true },
  ];

  it("shows live and pending side by side and marks only what changed", () => {
    const out = renderToString(<DiffTable type="collection" fields={fields} isChange />);
    expect(out).toContain("Yayındaki");
    expect(out).toContain("ilk");
    expect(out).toContain("değişti");
    expect(out.match(/Değişti</g)).toHaveLength(1);
    expect(out).toContain('data-changed="true"');
    expect(out).toContain('data-changed="false"');
  });

  it("leaves the live column empty for a first draft", () => {
    const out = renderToString(
      <DiffTable
        type="collection"
        fields={[{ field: "title", live: null, pending: "Yeni sayfa", changed: true }]}
        isChange={false}
      />,
    );
    expect(out).toContain("Şu an");
    expect(out).toContain("Yeni sayfa");
    expect(out).not.toContain("Yayındaki");
  });
});

describe("DiffTable preview", () => {
  afterEach(cleanup);

  const field = (name: string, live: string | null, pending: string) => ({
    field: name,
    live,
    pending,
    changed: live !== pending,
  });
  const page = [field("title", "SSS", "SSS"), field("body", "# Eski", "# Yeni")];
  const button = (name: string) => screen.getByRole("button", { name });
  const box = (name: string) => screen.getByRole("region", { name });
  const preview = () => userEvent.click(button("Önizleme"));

  it("starts on the raw text, with differences marked", () => {
    render(<DiffTable type="static_page" fields={page} isChange />);
    expect(button("Metin").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("cell", { name: "# Yeni" })).toBeTruthy();
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.getByText("Değişti")).toBeTruthy();
  });

  it("renders the live and the waiting text, then goes back to the raw text", async () => {
    render(<DiffTable type="static_page" fields={page} isChange />);
    await preview();
    expect(within(box("Yayındaki")).getByRole("heading", { level: 1 }).textContent).toBe("Eski");
    expect(within(box("Bekleyen")).getByRole("heading", { level: 1 }).textContent).toBe("Yeni");
    expect(screen.queryByRole("cell", { name: "# Yeni" })).toBeNull();
    expect(screen.getByRole("cell", { name: "Başlık" })).toBeTruthy();
    // Both versions of the text are marked.
    expect(screen.getAllByText("Değişti")).toHaveLength(2);
    await userEvent.click(button("Metin"));
    expect(screen.getByRole("cell", { name: "# Yeni" })).toBeTruthy();
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("does not mark text that is the same", async () => {
    const same = [field("title", "A", "B"), field("body", "metin", "metin")];
    render(<DiffTable type="static_page" fields={same} isChange />);
    await preview();
    expect(within(box("Bekleyen").parentElement as HTMLElement).queryByText("Değişti")).toBeNull();
  });

  it("follows the Campaign page's heading rules", async () => {
    const fields = [field("description", "# Eski", "# Yeni")];
    render(<DiffTable type="campaign_page" fields={fields} isChange />);
    await preview();
    expect(within(box("Bekleyen")).getByRole("heading", { level: 3 }).textContent).toBe("Yeni");
    expect(within(box("Yayındaki")).getByRole("heading", { level: 3 }).textContent).toBe("Eski");
  });

  it("shows only the waiting text of a first draft", async () => {
    const fields = [{ field: "body", live: null, pending: "# İlk", changed: true }];
    render(<DiffTable type="static_page" fields={fields} isChange={false} />);
    await preview();
    expect(within(box("Bekleyen")).getByRole("heading").textContent).toBe("İlk");
    expect(screen.queryByRole("region", { name: "Yayındaki" })).toBeNull();
  });

  it.each(["collection", "home_layout"])("offers no preview for %s", (type) => {
    render(<DiffTable type={type} fields={[field("description", "a", "b")]} isChange />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
