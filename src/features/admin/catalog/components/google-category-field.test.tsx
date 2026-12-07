// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Me } from "@/lib/api/me";
import { CategoriesScreen } from "./categories-screen";

const api = vi.hoisted(() => ({ GET: vi.fn(), PATCH: vi.fn() }));
vi.mock("@/lib/api/clients", () => ({ adminApi: api }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
};

const me = {
  id: 1,
  email: "a@b.c",
  name: "A",
  role: "staff",
  permissions: ["manage_categories"],
  mfa_required: false,
  mfa_enrolled: true,
} as Me;

const ELBISELER = {
  id: 2271,
  path: "Kıyafet ve Aksesuarlar > Giyim Eşyaları > Elbiseler",
};

const category = (google: object | null) => ({
  id: 5,
  name: "Elbise",
  slug: "elbise",
  parent_id: null,
  depth: 1,
  child_count: 0,
  product_count: 0,
  menu_item_count: 0,
  sort_order: 0,
  is_hidden: false,
  show_on_home: false,
  home_order: 0,
  description: "",
  seo_title: "",
  seo_description: "",
  google_category: google,
  image: null,
});

async function open(google: object | null) {
  api.GET.mockImplementation(async (url: string) => ({
    data: url.includes("google-categories") ? [ELBISELER] : [category(google)],
  }));
  api.PATCH.mockResolvedValue({ data: category(google) });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Suspense>
        <CategoriesScreen me={me} />
      </Suspense>
    </QueryClientProvider>,
  );
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Elbise düzenle" }));
  return user;
}

async function saved(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Kaydet" }));
  await waitFor(() => expect(api.PATCH).toHaveBeenCalled());
  return api.PATCH.mock.calls[0]?.[1].body;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Category Google category", () => {
  it("searches as the Owner types, and saves the one picked", async () => {
    const user = await open(null);
    await user.type(screen.getByLabelText("Google kategorisi"), "elbise");
    await user.click(await screen.findByRole("button", { name: ELBISELER.path }));
    expect(api.GET).toHaveBeenCalledWith("/api/admin/google-categories", {
      params: { query: { q: "elbise" } },
    });
    expect(screen.getByText(`Seçili: ${ELBISELER.path}`)).toBeTruthy();
    expect(await saved(user)).toMatchObject({ google_category_id: 2271 });
  });

  it("shows its own choice and sends null once it is cleared", async () => {
    const user = await open({ ...ELBISELER, inherited: false });
    expect(screen.getByText(`Seçili: ${ELBISELER.path}`)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Temizle" }));
    expect(screen.queryByText(`Seçili: ${ELBISELER.path}`)).toBeNull();
    expect(await saved(user)).toMatchObject({ google_category_id: null });
  });

  it("says when it comes from above, and leaves it alone unless changed", async () => {
    const user = await open({ ...ELBISELER, inherited: true });
    expect(screen.getByText(`Devralındı: ${ELBISELER.path}`)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Temizle" })).toBeNull();
    expect(await saved(user)).not.toHaveProperty("google_category_id");
  });
});
