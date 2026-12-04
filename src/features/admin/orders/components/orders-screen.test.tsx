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
import type { OrderRow } from "../queries";
import { OrdersScreen } from "./orders-screen";

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }));
vi.mock("@/lib/api/clients", () => ({ adminApi: api }));

const row = (number: string, over: Partial<OrderRow> = {}): OrderRow => ({
  number,
  placed_at: "2026-12-01T10:00:00Z",
  status: "new",
  payment_status: "unpaid",
  customer: "Ayşe Yılmaz",
  email: "a@b.c",
  total: "200.00",
  item_count: 1,
  actions: ["mark_paid", "cancel", "edit_shipping"],
  ...over,
});
const preparing = (number: string) =>
  row(number, {
    status: "preparing",
    payment_status: "paid",
    actions: ["cancel", "ship", "edit_shipping"],
  });
const shipped = (number: string) =>
  row(number, { status: "shipped", actions: ["mark_paid", "deliver"] });

const who = (role: Me["role"], permissions: string[]): Me => ({
  id: 1,
  email: "a@b.c",
  name: "A",
  role,
  permissions,
  mfa_required: false,
  mfa_enrolled: true,
});
const staff = who("staff", ["view_orders", "manage_orders", "mark_paid"]);

async function show(rows: OrderRow[], me: Me = staff) {
  api.GET.mockImplementation(async (path: string) => ({
    data: path.endsWith("carriers") ? ["Yurtiçi"] : { items: rows, total: rows.length },
  }));
  const root = createRootRoute({
    component: () => (
      <OrdersScreen search={{ page: 1, size: 25 }} me={me} onSearchChange={() => {}} />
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

type User = Awaited<ReturnType<typeof show>>;
const tick = (user: User, ...numbers: string[]) =>
  numbers.reduce(
    (before, n) => before.then(() => user.click(screen.getByLabelText(`${n} seç`))),
    Promise.resolve(),
  );
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const dialog = () => within(screen.getByRole("dialog"));
const menu = async (user: User, number: string) => {
  await user.click(button(`${number} işlemleri`));
  return screen.getAllByRole("menuitem").map((i) => i.textContent);
};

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

describe("row menu", () => {
  it("offers only what fits the Order's status", async () => {
    const user = await show([shipped("100"), preparing("101")]);
    expect(await menu(user, "100")).toEqual(["Teslim edildi", "Ödendi işaretle"]);
    await user.keyboard("{Escape}");
    // A paid Order's cancel is the Owner's.
    expect(await menu(user, "101")).toEqual(["Kargola"]);
  });

  it("lets the Owner cancel a paid Order, with the reason the dialog requires", async () => {
    const owner = who("owner", [...staff.permissions, "cancel_paid_orders"]);
    const user = await show([preparing("101")], owner);
    await menu(user, "101");
    await user.click(screen.getByRole("menuitem", { name: "İptal et" }));
    await user.click(dialog().getByRole("button", { name: "Kaydet" }));
    expect(api.POST).not.toHaveBeenCalled();
    await user.type(dialog().getByLabelText("Gerekçe"), "Müşteri istedi");
    await user.click(dialog().getByRole("button", { name: "Kaydet" }));
    expect(api.POST).toHaveBeenCalledWith("/api/admin/orders/{number}/cancel", {
      params: { path: { number: "101" } },
      body: { reason: "Müşteri istedi" },
    });
  });

  it("confirms delivery, saying cash on delivery is recorded as paid", async () => {
    const user = await show([shipped("100")]);
    await menu(user, "100");
    await user.click(screen.getByRole("menuitem", { name: "Teslim edildi" }));
    expect(dialog().getByText(/Kapıda ödemeli.*ödendi olarak kaydedilir/)).toBeTruthy();
    expect(api.POST).not.toHaveBeenCalled();
    await user.click(dialog().getByRole("button", { name: "Onayla" }));
    expect(api.POST).toHaveBeenCalledWith("/api/admin/orders/{number}/deliver", {
      params: { path: { number: "100" } },
    });
  });
});

describe("row actions", () => {
  it("records one row's payment only once confirmed", async () => {
    const user = await show([row("100")]);
    await menu(user, "100");
    await user.click(screen.getByRole("menuitem", { name: "Ödendi işaretle" }));
    expect(api.POST).not.toHaveBeenCalled();
    await user.click(dialog().getByRole("button", { name: "Onayla" }));
    expect(api.POST).toHaveBeenCalledWith("/api/admin/orders/{number}/pay", {
      params: { path: { number: "100" } },
      body: { amount: "200.00" },
    });
  });

  it("ships one row through the single-item endpoint", async () => {
    const user = await show([preparing("101")]);
    await menu(user, "101");
    await user.click(screen.getByRole("menuitem", { name: "Kargola" }));
    await user.type(dialog().getByLabelText("101 · takip numarası"), "A1");
    await user.click(dialog().getByRole("button", { name: "Kargola" }));
    expect(api.POST).toHaveBeenCalledExactlyOnceWith("/api/admin/orders/{number}/ship", {
      params: { path: { number: "101" } },
      body: { carrier: "Yurtiçi", tracking_number: "A1" },
    });
  });
});

describe("batches", () => {
  it("counts how many ticked Orders each action fits", async () => {
    const user = await show([row("100"), preparing("101"), shipped("102")]);
    await tick(user, "100", "101", "102");
    expect(button("Ödendi işaretle (2/3)")).toBeTruthy();
    expect(button("Kargola (1/3)")).toBeTruthy();
    expect(button("Teslim edildi (1/3)")).toBeTruthy();
  });

  it("hides what the role can never do", async () => {
    const user = await show([row("100")], who("staff", ["view_orders", "mark_paid"]));
    await tick(user, "100");
    expect(button("Ödendi işaretle (1/1)")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Kargola|Teslim edildi/ })).toBeNull();
  });

  it("sends an amount per Order, and keeps the failed ones ticked with their reason", async () => {
    const user = await show([row("100"), row("101", { total: "50.00" })]);
    api.POST.mockResolvedValue({
      data: [
        { number: "100", outcome: "ok" },
        { number: "101", outcome: "failed", code: "x", message: "Tutar uyuşmuyor." },
      ],
    });
    await tick(user, "100", "101");
    await user.click(button("Ödendi işaretle (2/2)"));
    expect(dialog().getByText(/2 sipariş/)).toBeTruthy();
    await user.click(dialog().getByRole("button", { name: "Onayla" }));

    expect(api.POST).toHaveBeenCalledWith("/api/admin/orders/bulk/pay", {
      body: {
        items: [
          { number: "100", amount: "200.00" },
          { number: "101", amount: "50.00" },
        ],
      },
    });
    expect(await screen.findByText("Tutar uyuşmuyor.")).toBeTruthy();
    expect((screen.getByLabelText("100 seç") as HTMLInputElement).checked).toBe(false);
    expect((screen.getByLabelText("101 seç") as HTMLInputElement).checked).toBe(true);
  });

  it("ships with one carrier and a tracking number per Order", async () => {
    const user = await show([preparing("101"), preparing("102")]);
    await tick(user, "101", "102");
    await user.click(button("Kargola (2/2)"));
    await user.type(dialog().getByLabelText("101 · takip numarası"), "A1");
    await user.type(dialog().getByLabelText("102 · takip numarası"), "B2");
    await user.click(dialog().getByRole("button", { name: "Kargola" }));
    expect(api.POST).toHaveBeenCalledWith("/api/admin/orders/bulk/ship", {
      body: {
        carrier: "Yurtiçi",
        items: [
          { number: "101", tracking_number: "A1" },
          { number: "102", tracking_number: "B2" },
        ],
      },
    });
  });

  it("delivers the Orders that fit", async () => {
    const user = await show([shipped("100"), row("101")]);
    await tick(user, "100", "101");
    await user.click(button("Teslim edildi (1/2)"));
    expect(dialog().getByText(/Kapıda ödemeli/)).toBeTruthy();
    await user.click(dialog().getByRole("button", { name: "Onayla" }));
    expect(api.POST).toHaveBeenCalledWith("/api/admin/orders/bulk/deliver", {
      body: { numbers: ["100"] },
    });
  });
});
