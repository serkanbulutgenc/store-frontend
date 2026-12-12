// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Me } from "@/lib/api/me";
import { AuditScreen } from "./audit/audit-screen";
import { CampaignsScreen } from "./campaigns/campaigns-screen";
import { StockScreen } from "./catalog/components/stock-screen";
import { DeletionsScreen } from "./staff/deletions-screen";
import { StaffScreen } from "./staff/staff-screen";
import { VouchersScreen } from "./vouchers/vouchers-screen";

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), DELETE: vi.fn() }));
vi.mock("@/lib/api/clients", () => ({ adminApi: api }));

const who = (permissions: string[]): Me => ({
  id: 1,
  email: "a@b.c",
  name: "A",
  role: "staff",
  permissions,
  mfa_required: false,
  mfa_enrolled: true,
});

const at = "2026-01-01T10:00:00Z";
const page = { page: 1, size: 10 as const };
const nothing = () => {};

// jsdom has no modal dialogs.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
};

async function show(row: object, element: ReactNode) {
  api.GET.mockResolvedValue({ data: { items: [row], total: 1, page: 1, page_size: 10 } });
  const root = createRootRoute({ component: () => element });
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
  return { user: userEvent.setup(), router };
}

async function openMenu(user: ReturnType<typeof userEvent.setup>, name: string) {
  // The row's only button is its menu.
  const buttons = [...screen.getByRole("table").querySelectorAll("tbody button")];
  expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual([`${name} işlemleri`]);
  expect(screen.getByRole("table").querySelector("tbody a[aria-label]")).toBeNull();
  await user.click(screen.getByRole("button", { name: `${name} işlemleri` }));
  return screen.getAllByRole("menuitem").map((i) => i.textContent);
}
const pick = (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(screen.getByRole("menuitem", { name }));

const campaign = {
  id: 7,
  name: "Yaz",
  status: "active",
  whole_store: false,
  percentage: "10",
  starts_at: at,
  ends_at: null,
  label: "100 TL üzeri",
  benefit: "free_shipping",
  orders: 0,
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("every row button is in the row menu", () => {
  it("Stock", async () => {
    const row = {
      variant_id: 3,
      product_title: "Elbise",
      colour: "Siyah",
      size: "M",
      options: [
        { name: "Renk", value: "Siyah", hex_code: "#000000" },
        { name: "Beden", value: "M", hex_code: null },
      ],
      sku: "X",
      on_hand: 1,
      threshold: 2,
    };
    const { user } = await show(
      row,
      <StockScreen search={page} me={who(["adjust_stock"])} onSearchChange={nothing} />,
    );
    expect(await openMenu(user, "Elbise · Siyah / M")).toEqual(["Düzelt"]);
    await pick(user, "Düzelt");
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("Vouchers", async () => {
    const row = {
      id: 1,
      code: "YAZ10",
      kind: "percentage",
      value: "10",
      minimum: "0",
      once_per_customer: false,
      starts_at: at,
      ends_at: null,
      status: "active",
      redemptions: 0,
      cap: null,
    };
    const { user } = await show(row, <VouchersScreen search={page} onSearchChange={nothing} />);
    expect(await openMenu(user, "YAZ10")).toEqual(["Düzenle", "Kapat", "Sil"]);
    await pick(user, "Sil");
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it.each([
    ["campaigns", "/admin/campaigns/7"],
    ["basket", "/admin/basket-campaigns/7"],
  ] as const)("the %s tab", async (tab, editor) => {
    const { user, router } = await show(
      campaign,
      <CampaignsScreen
        search={{ ...page, tab, ppage: 1, psize: 10 }}
        me={who(["manage_campaigns"])}
        onSearchChange={nothing}
      />,
    );
    // The name still links to the editor, so it can be opened in a new tab.
    expect(screen.getByRole("link", { name: "Yaz" }).getAttribute("href")).toBe(editor);
    expect(await openMenu(user, "Yaz")).toEqual(["Düzenle", "Kapat", "Sil"]);
    await pick(user, "Düzenle");
    expect(router.state.location.pathname).toBe(editor);
  });

  it("Staff", async () => {
    const row = {
      id: 2,
      email: "p@b.c",
      name: "P",
      role: "staff",
      is_active: true,
      last_login: null,
    };
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const { user } = await show(row, <StaffScreen search={page} onSearchChange={nothing} />);
    expect(await openMenu(user, "p@b.c")).toEqual(["Devre dışı bırak"]);
    await pick(user, "Devre dışı bırak");
    expect(confirm).toHaveBeenCalledOnce();
  });

  it("Deletion requests", async () => {
    const row = { id: 4, email: "m@b.c", name: "M", requested_at: at };
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const { user } = await show(row, <DeletionsScreen search={page} onSearchChange={nothing} />);
    expect(await openMenu(user, "m@b.c")).toEqual(["Anonimleştir", "Reddet"]);
    await pick(user, "Reddet");
    expect(confirm).toHaveBeenCalledExactlyOnceWith("m@b.c talebi reddedilsin mi?");
  });

  it("Audit log", async () => {
    const row = { id: 12, at, actor: "a@b.c", action: "export_run", summary: "" };
    const { user } = await show(row, <AuditScreen search={page} onSearchChange={nothing} />);
    expect(await openMenu(user, "Kayıt 12")).toEqual(["Ayrıntı"]);
    await pick(user, "Ayrıntı");
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});
