// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Me } from "@/lib/api/me";
import { BrandsScreen } from "./references";

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), PATCH: vi.fn() }));
vi.mock("@/lib/api/clients", () => ({ adminApi: api }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));

const staff: Me = {
  id: 1,
  email: "a@b.c",
  name: "A",
  role: "staff",
  permissions: ["manage_brands"],
  mfa_required: false,
  mfa_enrolled: true,
};

const brand = (own_brand: boolean) => ({
  id: 4,
  name: "Auraa",
  own_brand,
  menu_item_count: 0,
  logo_url: null,
  logo_status: "",
  logo_error: "",
});

async function show(rows: object[]) {
  api.GET.mockResolvedValue({ data: rows });
  api.POST.mockResolvedValue({ data: brand(true) });
  api.PATCH.mockResolvedValue({ data: brand(false) });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Suspense>
        <BrandsScreen me={staff} search={{ page: 1, size: 10 }} onSearchChange={() => {}} />
      </Suspense>
    </QueryClientProvider>,
  );
  await screen.findByRole("button", { name: "Yeni marka" });
  return userEvent.setup();
}

const ownBrand = () => screen.getByRole("checkbox", { name: "Kendi markamız" }) as HTMLInputElement;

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

describe("Own brand on the Brands screen", () => {
  it("creates a Brand as an Own brand when the box is ticked", async () => {
    const user = await show([]);
    await user.click(screen.getByRole("button", { name: "Yeni marka" }));
    expect(ownBrand().checked).toBe(false);
    await user.type(screen.getByLabelText("Ad"), "Auraa");
    await user.click(ownBrand());
    await user.click(screen.getByRole("button", { name: "Kaydet" }));
    await waitFor(() =>
      expect(api.POST).toHaveBeenCalledWith("/api/admin/brands", {
        body: { name: "Auraa", own_brand: true },
      }),
    );
  });

  it("shows an Own brand as ticked and clears it", async () => {
    const user = await show([brand(true)]);
    await user.click(await screen.findByRole("button", { name: "Auraa işlemleri" }));
    await user.click(screen.getByRole("menuitem", { name: "Düzenle" }));
    expect(ownBrand().checked).toBe(true);
    await user.click(ownBrand());
    await user.click(screen.getByRole("button", { name: "Kaydet" }));
    await waitFor(() =>
      expect(api.PATCH).toHaveBeenCalledWith("/api/admin/brands/{brand_id}", {
        params: { path: { brand_id: 4 } },
        body: { name: "Auraa", own_brand: false },
      }),
    );
  });
});
