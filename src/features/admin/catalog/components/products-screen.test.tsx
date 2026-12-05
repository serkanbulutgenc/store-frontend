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
import type { ProductListOut, ProductStatus } from "../queries";
import { ProductsScreen } from "./products-screen";

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), DELETE: vi.fn() }));
vi.mock("@/lib/api/clients", () => ({ adminApi: api }));

const product = (id: number, title: string, status: ProductStatus): ProductListOut => ({
  id,
  title,
  slug: title.toLowerCase(),
  status,
  category: null,
  campaign: null,
  shelf_price: "100.00",
  stock_total: 1,
  variant_count: 1,
  menu_item_count: 0,
});
const draft = product(1, "Elbise", "draft");
const bare = product(2, "Etek", "draft");
const live = product(3, "Gömlek", "published");
const archived = product(4, "Kaban", "archived");

const who = (permissions: string[]): Me => ({
  id: 1,
  email: "a@b.c",
  name: "A",
  role: "staff",
  permissions,
  mfa_required: false,
  mfa_enrolled: true,
});
const staff = who(["view_products", "manage_products"]);

async function show(items: ProductListOut[], me: Me = staff) {
  api.GET.mockImplementation(async (path: string) => ({
    data: path.endsWith("categories") ? [] : { items, total: items.length },
  }));
  const root = createRootRoute({
    component: () => (
      <ProductsScreen search={{ page: 1, size: 25 }} me={me} onSearchChange={() => {}} />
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
const box = (title: string) => screen.getByLabelText(`${title} seç`) as HTMLInputElement;
const dialog = () => within(screen.getByRole("dialog"));
const confirm = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(dialog().getByRole("button", { name: "Onayla" }));

beforeEach(() => {
  api.POST.mockResolvedValue({ data: [] });
  api.DELETE.mockResolvedValue({ data: {} });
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
  vi.clearAllMocks();
});

describe("Product row actions", () => {
  it.each([
    [draft, "Yayınla", "published"],
    [live, "Taslağa al", "draft"],
  ])("confirms $title's move, then uses the single-item endpoint", async (item, label, status) => {
    const user = await show([item]);
    await user.click(button(`${item.title} işlemleri`));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual([label]);
    await user.click(screen.getByRole("menuitem", { name: label }));
    expect(api.POST).not.toHaveBeenCalled();
    await confirm(user);
    expect(api.POST).toHaveBeenCalledExactlyOnceWith("/api/admin/products/{product_id}/status", {
      params: { path: { product_id: item.id } },
      body: { status },
    });
  });

  it("gives an archived Product no menu", async () => {
    await show([archived]);
    expect(screen.queryByRole("button", { name: "Kaban işlemleri" })).toBeNull();
  });

  it("offers nothing to someone who cannot manage Products", async () => {
    await show([draft], who(["view_products"]));
    expect(screen.queryByRole("button", { name: "Elbise işlemleri" })).toBeNull();
    expect(screen.queryByLabelText("Elbise seç")).toBeNull();
  });
});

describe("Product delete", () => {
  const owner = who(["view_products", "manage_products", "delete_catalogue"]);

  it("sits in the row menu, after the move, and asks before deleting", async () => {
    const user = await show([draft], owner);
    expect(screen.queryByRole("button", { name: "Elbise sil" })).toBeNull();
    await user.click(button("Elbise işlemleri"));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Yayınla", "Sil"]);
    // The menu is drawn on <body>: without the theme it has no background.
    expect(screen.getByRole("menu").getAttribute("data-theme")).toBe("admin");
    await user.click(screen.getByRole("menuitem", { name: "Sil" }));
    expect(api.DELETE).not.toHaveBeenCalled();
    expect(dialog().getByText("Elbise")).toBeTruthy();
    await user.click(dialog().getByRole("button", { name: "Sil" }));
    expect(api.DELETE).toHaveBeenCalledOnce();
  });

  it("is the only item for an archived Product", async () => {
    const user = await show([archived], owner);
    await user.click(button("Kaban işlemleri"));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Sil"]);
  });
});

describe("Product batches", () => {
  it("counts the drafts and the published, never the archived", async () => {
    const user = await show([draft, bare, live, archived]);
    await user.click(screen.getByLabelText("Sayfadaki tümünü seç"));
    expect(button("Yayınla (2/4)")).toBeTruthy();
    expect(button("Taslağa al (1/4)")).toBeTruthy();
  });

  it("publishes the drafts and keeps the failed one ticked with its reason", async () => {
    const user = await show([draft, bare, live]);
    api.POST.mockResolvedValue({
      data: [
        { id: 1, outcome: "ok" },
        { id: 2, outcome: "failed", code: "x", message: "Fotoğraf ekleyin." },
      ],
    });
    await user.click(screen.getByLabelText("Sayfadaki tümünü seç"));
    await user.click(button("Yayınla (2/3)"));
    expect(dialog().getByText(/2 ürün/)).toBeTruthy();
    expect(api.POST).not.toHaveBeenCalled();
    await confirm(user);

    expect(api.POST).toHaveBeenCalledExactlyOnceWith("/api/admin/products/bulk/status", {
      body: { ids: [1, 2], status: "published" },
    });
    expect(await screen.findByText("Fotoğraf ekleyin.")).toBeTruthy();
    expect(box("Etek").checked).toBe(true);
    expect(box("Elbise").checked).toBe(false);
  });

  it("takes the published back to draft", async () => {
    const user = await show([draft, live]);
    await user.click(screen.getByLabelText("Sayfadaki tümünü seç"));
    await user.click(button("Taslağa al (1/2)"));
    await confirm(user);
    expect(api.POST).toHaveBeenCalledExactlyOnceWith("/api/admin/products/bulk/status", {
      body: { ids: [3], status: "draft" },
    });
  });
});
