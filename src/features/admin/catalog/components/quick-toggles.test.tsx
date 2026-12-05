// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactNode, Suspense } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import type { Me } from "@/lib/api/me";
import { ColoursScreen } from "../references";
import { CategoriesScreen } from "./categories-screen";

const api = vi.hoisted(() => ({ GET: vi.fn(), PATCH: vi.fn() }));
vi.mock("@/lib/api/clients", () => ({ adminApi: api }));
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

const paging = { search: { page: 1, size: 10 as const }, onSearchChange: () => {} };

/** The API holds one row; a PATCH changes what the next read returns. */
async function show(row: Record<string, unknown>, screenFor: ReactNode) {
  let stored = row;
  api.GET.mockImplementation(async () => ({ data: [stored] }));
  api.PATCH.mockImplementation(async (_path: string, { body }: { body: object }) => {
    stored = { ...stored, ...body };
    return { data: stored };
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Suspense>{screenFor}</Suspense>
    </QueryClientProvider>,
  );
  await screen.findByText("Bordo");
  return userEvent.setup();
}
const button = (name: string) => screen.getByRole("button", { name });
const menu = () => screen.queryByRole("button", { name: "Bordo işlemleri" });
async function openMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(button("Bordo işlemleri"));
}
const item = (name: string) => screen.getByRole("menuitem", { name });
const missing = (name: string) => expect(screen.queryByRole("button", { name })).toBeNull();

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Colour on/off", () => {
  const colour = (is_active: boolean) => ({
    id: 3,
    name: "Bordo",
    code: "BRD",
    hex_code: "#6b2d5c",
    is_active,
  });
  const manager = who(["manage_colours"]);

  it.each([
    [true, "Pasifleştir", "Aktifleştir", "Pasif", "Renk pasifleştirildi."],
    [false, "Aktifleştir", "Pasifleştir", "Aktif", "Renk aktifleştirildi."],
  ])("flips an active=%s Colour at once and shows it", async (active, from, to, cell, done) => {
    const user = await show(colour(active), <ColoursScreen me={manager} {...paging} />);
    await openMenu(user);
    await user.click(item(from));
    expect(api.PATCH).toHaveBeenCalledExactlyOnceWith("/api/admin/colours/{colour_id}", {
      params: { path: { colour_id: 3 } },
      body: { is_active: !active },
    });
    expect(await screen.findByRole("cell", { name: cell })).toBeTruthy();
    await openMenu(user);
    expect(item(to)).toBeTruthy();
    expect(toast.success).toHaveBeenCalledWith(done);
  });

  it("shows why it failed and keeps the old state", async () => {
    const user = await show(colour(true), <ColoursScreen me={manager} {...paging} />);
    api.PATCH.mockRejectedValue(new ApiError(409, "x", "Renk kullanımda."));
    await openMenu(user);
    await user.click(item("Pasifleştir"));
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith("Renk kullanımda."));
    expect(screen.getByRole("cell", { name: "Aktif" })).toBeTruthy();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("offers nothing to someone who cannot manage Colours", async () => {
    await show(colour(true), <ColoursScreen me={who([])} {...paging} />);
    expect(menu()).toBeNull();
  });
});

describe("Category show on home page", () => {
  const category = (show_on_home: boolean) => ({
    id: 5,
    name: "Bordo",
    slug: "bordo",
    parent_id: null,
    depth: 1,
    child_count: 0,
    product_count: 0,
    menu_item_count: 0,
    sort_order: 0,
    is_hidden: false,
    show_on_home,
    home_order: 0,
    description: "",
    seo_title: "",
    seo_description: "",
    image: null,
  });
  const editor = who(["manage_categories"]);

  it.each([
    [false, "Bordo ana sayfada göster", "Bordo ana sayfadan kaldır"],
    [true, "Bordo ana sayfadan kaldır", "Bordo ana sayfada göster"],
  ])("flips show_on_home=%s at once and shows it", async (on, from, to) => {
    const user = await show(category(on), <CategoriesScreen me={editor} />);
    await user.click(button(from));
    expect(api.PATCH).toHaveBeenCalledExactlyOnceWith("/api/admin/categories/{category_id}", {
      params: { path: { category_id: 5 } },
      body: { show_on_home: !on },
    });
    expect(await screen.findByRole("button", { name: to })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows why it failed and keeps the old state", async () => {
    const user = await show(category(false), <CategoriesScreen me={editor} />);
    api.PATCH.mockRejectedValue(new ApiError(422, "x", "Olmadı."));
    await user.click(button("Bordo ana sayfada göster"));
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith("Olmadı."));
    expect(button("Bordo ana sayfada göster")).toBeTruthy();
  });

  it("offers nothing to someone who cannot edit the Category", async () => {
    await show(category(false), <CategoriesScreen me={who([])} />);
    missing("Bordo ana sayfada göster");
  });
});
