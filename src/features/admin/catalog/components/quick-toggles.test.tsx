// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactNode, Suspense } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import type { Me } from "@/lib/api/me";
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

const _paging = { search: { page: 1, size: 10 as const }, onSearchChange: () => {} };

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
const _menu = () => screen.queryByRole("button", { name: "Bordo işlemleri" });
async function _openMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(button("Bordo işlemleri"));
}
const _item = (name: string) => screen.getByRole("menuitem", { name });
const missing = (name: string) => expect(screen.queryByRole("button", { name })).toBeNull();

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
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
