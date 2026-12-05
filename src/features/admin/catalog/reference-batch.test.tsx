// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactNode, Suspense } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Me } from "@/lib/api/me";
import { ProductClassesScreen } from "./product-classes";
import { BrandsScreen, ColoursScreen, SuppliersScreen } from "./references";

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn() }));
vi.mock("@/lib/api/clients", () => ({ adminApi: api }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const who = (permissions: string[]): Me => ({
  id: 1,
  email: "a@b.c",
  name: "A",
  role: "staff",
  permissions,
  mfa_required: false,
  mfa_enrolled: true,
});

// jsdom has no modal dialogs.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const paging = { search: { page: 1, size: 10 as const }, onSearchChange: () => {} };

type Result = { id: number; outcome: "ok" | "skipped" | "failed"; message?: string };

/** The API holds `rows`; after a batch, the next read returns `after`. */
async function show(rows: object[], screenFor: ReactNode, results: Result[] = [], after = rows) {
  let stored = rows;
  api.GET.mockImplementation(async () => ({ data: stored }));
  api.POST.mockImplementation(async () => {
    stored = after;
    return { data: results };
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Suspense>{screenFor}</Suspense>
    </QueryClientProvider>,
  );
  await screen.findByRole("table");
  return userEvent.setup();
}
const button = (name: string) => screen.getByRole("button", { name });
const box = (name: string) => screen.getByLabelText(`${name} seç`) as HTMLInputElement;
const confirm = (user: ReturnType<typeof userEvent.setup>) => user.click(button("Onayla"));

const brand = (id: number, name: string) => ({
  id,
  name,
  menu_item_count: 0,
  logo_url: null,
  logo_status: "",
  logo_error: "",
});
const owner = (manage: string) => who([manage, "delete_catalogue"]);

describe("Brands batch delete", () => {
  const rows = [brand(1, "Aura"), brand(2, "Eski")];
  const reason = "Bu markayı 1 ürün kullanıyor; silinemez.";

  it("deletes the ticked after a confirm, keeping the refused one ticked with why", async () => {
    const user = await show(
      rows,
      <BrandsScreen me={owner("manage_brands")} {...paging} />,
      [
        { id: 1, outcome: "failed", message: reason },
        { id: 2, outcome: "ok" },
      ],
      [rows[0] as object],
    );
    await user.click(screen.getByLabelText("Sayfadaki tümünü seç"));
    expect(screen.getByText("2 marka seçili")).toBeTruthy();
    await user.click(button("Sil (2)"));
    expect(screen.getByText("2 marka kalıcı olarak silinsin mi?")).toBeTruthy();
    expect(api.POST).not.toHaveBeenCalled();
    await confirm(user);

    expect(api.POST).toHaveBeenCalledExactlyOnceWith("/api/admin/brands/bulk/delete", {
      body: { ids: [1, 2] },
    });
    expect(await screen.findByText(reason)).toBeTruthy();
    expect(box("Aura").checked).toBe(true);
    expect(screen.queryByText("Eski")).toBeNull();
    expect(screen.getByText("1 marka seçili")).toBeTruthy();
    expect(toast.error).toHaveBeenCalledWith("1 marka silindi. 1 marka başarısız.");
  });
});

const colour = (id: number, name: string, is_active: boolean) => ({
  id,
  name,
  code: name.slice(0, 3),
  hex_code: "#6b2d5c",
  is_active,
});
const mixed = [colour(1, "Bordo", true), colour(2, "Siyah", false)];

describe("Colours batch", () => {
  it.each([
    ["Pasifleştir (1/2)", false, 1, "1 renk pasifleştirilsin mi?", "1 renk pasifleştirildi."],
    ["Aktifleştir (1/2)", true, 2, "1 renk aktifleştirilsin mi?", "1 renk aktifleştirildi."],
  ])("%s sends only the Colours it changes", async (label, is_active, id, question, done) => {
    const user = await show(mixed, <ColoursScreen me={who(["manage_colours"])} {...paging} />, [
      { id, outcome: "ok" },
    ]);
    await user.click(screen.getByLabelText("Sayfadaki tümünü seç"));
    await user.click(button(label));
    expect(screen.getByText(question)).toBeTruthy();
    expect(api.POST).not.toHaveBeenCalled();
    await confirm(user);

    expect(api.POST).toHaveBeenCalledExactlyOnceWith("/api/admin/colours/bulk/active", {
      body: { ids: [id], is_active },
    });
    expect(toast.success).toHaveBeenCalledWith(done);
  });
});

describe("Colours batch delete", () => {
  it("deletes every ticked Colour and keeps the refused one ticked with why", async () => {
    const reason = "Bu rengi 1 varyant kullanıyor; silinemez. Pasif yapabilirsiniz.";
    const user = await show(
      mixed,
      <ColoursScreen me={owner("manage_colours")} {...paging} />,
      [
        { id: 1, outcome: "failed", message: reason },
        { id: 2, outcome: "ok" },
      ],
      [mixed[0] as object],
    );
    await user.click(screen.getByLabelText("Sayfadaki tümünü seç"));
    await user.click(button("Sil (2)"));
    expect(screen.getByText("2 renk kalıcı olarak silinsin mi?")).toBeTruthy();
    await confirm(user);

    expect(api.POST).toHaveBeenCalledExactlyOnceWith("/api/admin/colours/bulk/delete", {
      body: { ids: [1, 2] },
    });
    expect(await screen.findByText(reason)).toBeTruthy();
    expect(box("Bordo").checked).toBe(true);
  });
});

/** Ticks every row, deletes them and returns once the report is in. */
async function deleteAll(screenFor: ReactNode, rows: object[], question: string) {
  const user = await show(rows, screenFor, [{ id: 1, outcome: "ok" }], []);
  await user.click(screen.getByLabelText("Sayfadaki tümünü seç"));
  await user.click(button("Sil (1)"));
  expect(screen.getByText(question)).toBeTruthy();
  await confirm(user);
  await screen.findByRole("cell", { name: "Kayıt yok." });
}

describe("Suppliers batch delete", () => {
  it("deletes the ticked Suppliers", async () => {
    await deleteAll(
      <SuppliersScreen me={owner("manage_suppliers")} {...paging} />,
      [{ id: 1, name: "Mersin", code: "MT" }],
      "1 tedarikçi kalıcı olarak silinsin mi?",
    );
    expect(api.POST).toHaveBeenCalledExactlyOnceWith("/api/admin/suppliers/bulk/delete", {
      body: { ids: [1] },
    });
    expect(toast.success).toHaveBeenCalledWith("1 tedarikçi silindi.");
  });
});

const productClass = {
  id: 1,
  name: "Giyim",
  size_scheme: "letters",
  default_kdv_rate: "10.00",
  is_hygiene: false,
  default_desi: 1,
  product_count: 0,
};

describe("Product classes batch delete", () => {
  // The class delete needs `manage_product_classes`, not `delete_catalogue`.
  it("deletes the ticked classes", async () => {
    await deleteAll(
      <ProductClassesScreen me={who(["manage_product_classes"])} {...paging} />,
      [productClass],
      "1 sınıf kalıcı olarak silinsin mi?",
    );
    expect(api.POST).toHaveBeenCalledExactlyOnceWith("/api/admin/product-classes/bulk/delete", {
      body: { ids: [1] },
    });
    expect(toast.success).toHaveBeenCalledWith("1 sınıf silindi.");
  });
});

describe("Who gets the tick boxes", () => {
  it("offers a Colour manager who may not delete only the switches", async () => {
    const user = await show(mixed, <ColoursScreen me={who(["manage_colours"])} {...paging} />);
    await user.click(box("Bordo"));
    expect(button("Pasifleştir (1/1)")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Sil/ })).toBeNull();
  });

  it.each([
    ["Brands", <BrandsScreen key="b" me={who(["manage_brands"])} {...paging} />, brand(1, "A")],
    [
      "Suppliers",
      <SuppliersScreen key="s" me={who(["manage_suppliers"])} {...paging} />,
      { id: 1, name: "A", code: "A" },
    ],
  ])("offers none on %s to someone who may not delete", async (_list, screenFor, row) => {
    await show([row], screenFor);
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});
