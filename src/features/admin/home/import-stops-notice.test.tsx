// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ImportStopsNotice } from "./import-stops-notice";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, params }: { children: React.ReactNode; params?: { sourceId: string } }) => (
    <a href={`/admin/import-sources/run/${params?.sourceId}`}>{children}</a>
  ),
}));

const row = (over: Record<string, unknown> = {}) => ({
  source_id: 7,
  source: "Tedarikçi A",
  run_id: 31,
  reasons: ["Dosya boş: hiç ürün içermiyor.", "Daha önce alınan 10 üründen 5 tanesi dosyada yok."],
  stopped_at: "2026-12-07T10:00:00Z",
  status: "stopped",
  trigger: "manual",
  ...over,
});

afterEach(cleanup);

describe("the stopped-import notice on the Ana sayfa", () => {
  it("shows nothing when no import was stopped or the Owner may not see it", () => {
    const { container, rerender } = render(<ImportStopsNotice data={undefined} />);
    expect(container.textContent).toBe("");
    rerender(<ImportStopsNotice data={{ count: 0, rows: [] }} />);
    expect(container.textContent).toBe("");
  });

  it("names each stopped source with every reason and says nothing was changed", () => {
    render(<ImportStopsNotice data={{ count: 1, rows: [row()] as never }} />);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("Güvenlik freni");
    expect(alert.textContent).toContain("hiçbir şey değiştirilmedi");
    expect(screen.getByText("Dosya boş: hiç ürün içermiyor.")).toBeTruthy();
    expect(screen.getByText(/5 tanesi dosyada yok/)).toBeTruthy();
  });

  it("links the source to its import screen", () => {
    render(<ImportStopsNotice data={{ count: 1, rows: [row()] as never }} />);
    const link = screen.getByRole("link", { name: "Tedarikçi A" });
    expect(link.getAttribute("href")).toBe("/admin/import-sources/run/7");
  });

  it("calls a failed fetch a failure, and marks scheduled ones", () => {
    const rows = [row({ status: "failed", trigger: "scheduled", reasons: ["Adres okunamadı."] })];
    render(<ImportStopsNotice data={{ count: 1, rows: rows as never }} />);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("başarısız oldu");
    expect(alert.textContent).not.toContain("hiçbir şey değiştirilmedi");
    expect(alert.textContent).toContain("otomatik getirme");
    expect(screen.getByText("Adres okunamadı.")).toBeTruthy();
  });

  it("lists several sources", () => {
    const rows = [row(), row({ source_id: 8, source: "Tedarikçi B", run_id: 32, reasons: ["x"] })];
    render(<ImportStopsNotice data={{ count: 2, rows: rows as never }} />);
    expect(screen.getByRole("link", { name: "Tedarikçi B" })).toBeTruthy();
    expect(screen.getAllByRole("listitem").length).toBeGreaterThanOrEqual(2);
  });
});
