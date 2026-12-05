// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Me } from "@/lib/api/me";
import type { ReturnRow } from "../queries";
import { ReturnsScreen } from "./returns-screen";

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }));
vi.mock("@/lib/api/clients", () => ({ adminApi: api }));

const row = (id: number, over: Partial<ReturnRow> = {}): ReturnRow => ({
  id,
  number: "100",
  customer: "Ayşe Yılmaz",
  status: "requested",
  reason: "wrong_size",
  requested_at: "2026-12-01T10:00:00Z",
  item_count: 1,
  actions: ["approve", "reject"],
  ...over,
});
const approved = (id: number) => row(id, { status: "approved", actions: ["receive"] });

const who = (permissions: string[]): Me => ({
  id: 1,
  email: "a@b.c",
  name: "A",
  role: "staff",
  permissions,
  mfa_required: false,
  mfa_enrolled: true,
});
const staff = who(["view_orders", "manage_orders"]);

async function show(rows: ReturnRow[], me: Me = staff) {
  api.GET.mockResolvedValue({ data: { items: rows, total: rows.length } });
  const root = createRootRoute({
    component: () => (
      <ReturnsScreen search={{ page: 1, size: 25 }} me={me} onSearchChange={() => {}} />
    ),
  });
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByRole("table");
  return userEvent.setup();
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const dialog = () => within(screen.getByRole("dialog"));
const box = (id: number) => screen.getByLabelText(`100 #${id} seç`) as HTMLInputElement;

beforeEach(() => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  api.POST.mockResolvedValue({ data: [] });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("row actions", () => {
  it("offers approve and reject on a waiting request only", async () => {
    const user = await show([row(1), approved(2)]);
    expect(screen.queryByRole("button", { name: "100 #2 işlemleri" })).toBeNull();
    await user.click(button("100 #1 işlemleri"));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Onayla", "Reddet"]);
  });

  it("approves one request through the single endpoint, once confirmed", async () => {
    const user = await show([row(1)]);
    await user.click(button("100 #1 işlemleri"));
    await user.click(screen.getByRole("menuitem", { name: "Onayla" }));
    expect(api.POST).not.toHaveBeenCalled();
    await user.click(dialog().getByRole("button", { name: "Onayla" }));
    expect(api.POST).toHaveBeenCalledExactlyOnceWith(
      "/api/admin/orders/{number}/returns/{return_id}/approve",
      { params: { path: { number: "100", return_id: 1 } } },
    );
  });

  it("rejects only with a reason", async () => {
    const user = await show([row(1)]);
    await user.click(button("100 #1 işlemleri"));
    await user.click(screen.getByRole("menuitem", { name: "Reddet" }));
    await user.click(dialog().getByRole("button", { name: "Kaydet" }));
    expect(api.POST).not.toHaveBeenCalled();
    await user.type(dialog().getByLabelText("Ret nedeni"), "Kullanılmış ürün");
    await user.click(dialog().getByRole("button", { name: "Kaydet" }));
    expect(api.POST).toHaveBeenCalledExactlyOnceWith(
      "/api/admin/orders/{number}/returns/{return_id}/reject",
      {
        params: { path: { number: "100", return_id: 1 } },
        body: { reason: "Kullanılmış ürün" },
      },
    );
  });
});

describe("batch approve", () => {
  it("is confirmed with the count of ticked requests it fits", async () => {
    const user = await show([row(1), approved(2), row(3)]);
    for (const id of [1, 2, 3]) await user.click(box(id));
    await user.click(button("Onayla (2/3)"));
    expect(dialog().getByText(/2 iade talebi onaylansın mı/)).toBeTruthy();
    expect(api.POST).not.toHaveBeenCalled();
    await user.click(dialog().getByRole("button", { name: "Onayla" }));
    expect(api.POST).toHaveBeenCalledExactlyOnceWith("/api/admin/returns/bulk/approve", {
      body: { ids: [1, 3] },
    });
  });

  it("keeps the failed ones ticked with their reason", async () => {
    const user = await show([row(1), row(2)]);
    api.POST.mockResolvedValue({
      data: [
        { id: 1, outcome: "ok" },
        { id: 2, outcome: "failed", code: "x", message: "Bu işlem yapılamaz." },
      ],
    });
    await user.click(box(1));
    await user.click(box(2));
    await user.click(button("Onayla (2/2)"));
    await user.click(dialog().getByRole("button", { name: "Onayla" }));
    expect(await screen.findByText("Bu işlem yapılamaz.")).toBeTruthy();
    expect(box(1).checked).toBe(false);
    expect(box(2).checked).toBe(true);
  });

  it("is not offered to a role that cannot decide returns", async () => {
    await show([row(1)], who(["view_orders"]));
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /işlemleri/ })).toBeNull();
  });
});
