// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactNode, Suspense } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Me } from "@/lib/api/me";
import { ProductClassesScreen } from "./product-classes";
import { BrandsScreen, ColoursScreen, SuppliersScreen } from "./references";

const api = vi.hoisted(() => ({ GET: vi.fn() }));
vi.mock("@/lib/api/clients", () => ({ adminApi: api }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));

const who = (permissions: string[]): Me => ({
  id: 1,
  email: "a@b.c",
  name: "A",
  role: "staff",
  permissions,
  mfa_required: false,
  mfa_enrolled: true,
});

/** Twelve rows, so the second page holds rows 11 and 12. */
const twelve = <T extends object>(extra: T) =>
  Array.from({ length: 12 }, (_, i) => ({ ...extra, id: i + 1, name: `row ${i + 1}` }));

async function show(rows: object[], screenFor: ReactNode) {
  api.GET.mockResolvedValue({ data: rows });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Suspense>{screenFor}</Suspense>
    </QueryClientProvider>,
  );
  await screen.findByRole("table");
  return userEvent.setup();
}
const menus = () =>
  screen.queryAllByRole("button", { name: / işlemleri$/ }).map((b) => b.ariaLabel);
const secondPage = ["row 11 işlemleri", "row 12 işlemleri"];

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

const page2 = { search: { page: 2, size: 10 as const }, onSearchChange: () => {} };

describe("Brands list", () => {
  const brands = twelve({ menu_item_count: 0, logo_url: null, logo_status: "", logo_error: "" });

  it("shows the page named in the URL and asks for the next one through it", async () => {
    const onSearchChange = vi.fn();
    const user = await show(
      brands,
      <BrandsScreen
        me={who(["manage_brands"])}
        search={{ page: 2, size: 10 }}
        onSearchChange={onSearchChange}
      />,
    );
    expect(menus()).toEqual(secondPage);
    expect(screen.getAllByText("12 kayıt")[0]).toBeTruthy();
    await user.click(screen.getAllByRole("button", { name: "Önceki" })[0] as HTMLElement);
    expect(onSearchChange).toHaveBeenCalledWith({ page: 1, size: 10 });
  });
});

describe("Reference list rows", () => {
  it("opens the dialog of the row picked on a later page", async () => {
    const user = await show(
      twelve({ code: "TDK" }),
      <SuppliersScreen me={who(["manage_suppliers"])} {...page2} />,
    );
    await user.click(screen.getByRole("button", { name: "row 12 işlemleri" }));
    await user.click(screen.getByRole("menuitem", { name: "Düzenle" }));
    expect(screen.getByDisplayValue("row 12")).toBeTruthy();
  });

  it("says so when there is nothing to list", async () => {
    await show([], <SuppliersScreen me={who(["manage_suppliers"])} {...page2} />);
    expect(screen.getByRole("cell", { name: "Kayıt yok." })).toBeTruthy();
  });
});

describe("Suppliers list", () => {
  it("shows the page named in the URL, with the code", async () => {
    await show(
      twelve({ code: "TDK" }),
      <SuppliersScreen me={who(["manage_suppliers"])} {...page2} />,
    );
    expect(menus()).toEqual(secondPage);
    expect(screen.getAllByRole("cell", { name: "TDK" })).toHaveLength(2);
  });
});

describe("Colours list", () => {
  it("shows the page named in the URL, with code and state", async () => {
    await show(
      twelve({ code: "BRD", hex_code: "#6b2d5c", is_active: false }),
      <ColoursScreen me={who(["manage_colours"])} {...page2} />,
    );
    expect(menus()).toEqual(secondPage);
    expect(screen.getAllByRole("cell", { name: "BRD" })).toHaveLength(2);
    expect(screen.getAllByRole("cell", { name: "Pasif" })).toHaveLength(2);
  });
});

const classes = twelve({
  size_scheme: "letters",
  default_kdv_rate: "10.00",
  is_hygiene: true,
  default_desi: 3,
  product_count: 7,
});

describe("Product classes list", () => {
  it("shows the page named in the URL, with every column", async () => {
    await show(classes, <ProductClassesScreen me={who(["manage_product_classes"])} {...page2} />);
    expect(menus()).toEqual(secondPage);
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "", // the tick boxes
      "Sınıf",
      "Beden düzeni",
      "KDV",
      "Hijyenik",
      "Desi",
      "Ürün",
      "",
    ]);
    for (const name of ["%10", "Evet", "3", "7"]) {
      expect(screen.getAllByRole("cell", { name })).toHaveLength(2);
    }
  });
});
