// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminReview } from "./queries";
import { ReviewsScreen } from "./reviews-screen";

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), DELETE: vi.fn() }));
vi.mock("@/lib/api/clients", () => ({ adminApi: api }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const review = (id: number, over: Partial<AdminReview> = {}): AdminReview => ({
  id,
  product_id: 5,
  product_title: "Elbise",
  author: "Ayşe K.",
  author_email: `${id}@b.c`,
  stars: 4,
  body: `Yorum ${id}`,
  status: "pending",
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
  moderated_by: null,
  moderated_at: null,
  ...over,
});

async function show(items: AdminReview[], canManage = true) {
  api.GET.mockResolvedValue({ data: { items, total: items.length, page: 1, page_size: 10 } });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Suspense>
        <ReviewsScreen
          search={{ status: "pending", page: 1 }}
          onSearchChange={() => {}}
          canManage={canManage}
        />
      </Suspense>
    </QueryClientProvider>,
  );
  await screen.findByText("Yorumlar");
  return userEvent.setup();
}

const box = (id: number) => screen.getByLabelText<HTMLInputElement>(`Elbise, ${id}@b.c seç`);
const button = (name: string) => screen.getByRole("button", { name });
const dialog = () => within(screen.getByRole("dialog"));

beforeEach(() => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("ReviewsScreen batches", () => {
  it("shows the selection bar only once a card is ticked, with the counts", async () => {
    const user = await show([review(1), review(2, { status: "published" })]);
    expect(screen.queryByText(/yorum seçili/)).toBeNull();

    await user.click(screen.getByLabelText("Sayfadaki tümünü seç"));

    expect(screen.getByText("2 yorum seçili")).toBeTruthy();
    expect(button("Onayla (1/2)")).toBeTruthy();
    expect(button("Reddet (2/2)")).toBeTruthy();
    await user.click(button("Seçimi temizle"));
    expect(box(1).checked).toBe(false);
  });

  it("confirms a batch, then keeps the failed Review ticked with its reason", async () => {
    api.POST.mockResolvedValue({
      data: [
        { id: 1, outcome: "ok" },
        { id: 2, outcome: "failed", message: "Kayıt bulunamadı." },
      ],
    });
    const user = await show([review(1), review(2)]);
    await user.click(box(1));
    await user.click(box(2));

    await user.click(button("Onayla (2/2)"));
    expect(dialog().getByText("2 yorum onaylanıp yayınlansın mı?")).toBeTruthy();
    expect(api.POST).not.toHaveBeenCalled();
    await user.click(dialog().getByRole("button", { name: "Onayla" }));

    expect(api.POST).toHaveBeenCalledWith("/api/admin/reviews/bulk/status", {
      body: { ids: [1, 2], status: "published" },
    });
    expect(toast.error).toHaveBeenCalledWith("1 yorum yayınlandı. 1 yorum başarısız.");
    expect(await screen.findByText("Kayıt bulunamadı.")).toBeTruthy();
    expect(box(2).checked).toBe(true);
    expect(box(1).checked).toBe(false);
  });

  it("rejects a batch", async () => {
    api.POST.mockResolvedValue({ data: [{ id: 1, outcome: "ok" }] });
    const user = await show([review(1)]);
    await user.click(box(1));
    await user.click(button("Reddet (1/1)"));
    expect(dialog().getByText("1 yorum reddedilsin mi?")).toBeTruthy();
    await user.click(dialog().getByRole("button", { name: "Onayla" }));

    expect(api.POST).toHaveBeenCalledWith("/api/admin/reviews/bulk/status", {
      body: { ids: [1], status: "rejected" },
    });
    expect(toast.success).toHaveBeenCalledWith("1 yorum reddedildi.");
  });

  it.each([
    ["Onayla", "approve", "“Elbise” yorumu onaylanıp yayınlansın mı?", "Yorum yayınlandı."],
    ["Reddet", "reject", "“Elbise” yorumu reddedilsin mi?", "Yorum reddedildi."],
  ])("confirms the card's own %s through the single endpoint", async (label, path, ask, done) => {
    api.POST.mockResolvedValue({ data: {} });
    const user = await show([review(1)]);

    await user.click(button(label));
    expect(dialog().getByText(ask)).toBeTruthy();
    expect(api.POST).not.toHaveBeenCalled();
    await user.click(dialog().getByRole("button", { name: "Onayla" }));

    expect(api.POST).toHaveBeenCalledExactlyOnceWith(`/api/admin/reviews/{review_id}/${path}`, {
      params: { path: { review_id: 1 } },
    });
    expect(toast.success).toHaveBeenCalledWith(done);
  });

  it("offers no selection without the permission", async () => {
    await show([review(1)], false);
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});
