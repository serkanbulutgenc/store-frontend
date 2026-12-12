// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { Me } from "@/lib/api/me";
import { OptionValuesScreen } from "./option-values-screen";

const api = vi.hoisted(() => ({ GET: vi.fn(), PATCH: vi.fn(), POST: vi.fn() }));
vi.mock("@/lib/api/clients", () => ({ adminApi: api }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a href="/">{children}</a>,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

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

const me = (permissions: string[]): Me => ({
  id: 1,
  email: "a@b.c",
  name: "A",
  role: "owner",
  permissions,
  mfa_required: false,
  mfa_enrolled: true,
});

const value = (id: number, name: string, extra = {}) => ({
  id,
  name,
  code: name.slice(0, 3).toUpperCase(),
  hex_code: "#ff0000",
  is_active: true,
  variant_count: 0,
  photo_count: 0,
  ...extra,
});
const renk = {
  id: 1,
  name: "Renk",
  meaning: "colour",
  class_count: 1,
  values: [value(10, "Kırmızı", { variant_count: 4 }), value(11, "Mavi", { is_active: false })],
};

async function show(permissions: string[]) {
  api.GET.mockResolvedValue({ data: [renk] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Suspense>
        <OptionValuesScreen me={me(permissions)} optionId={1} />
      </Suspense>
    </QueryClientProvider>,
  );
  await screen.findByText("Kırmızı");
  return userEvent.setup();
}

it("lists the values with their use, and a deactivated one is marked", async () => {
  await show(["manage_options"]);
  expect(screen.getByText("4 varyant")).toBeTruthy();
  expect(screen.getByText("Pasif")).toBeTruthy();
});

it("deactivates a value", async () => {
  api.PATCH.mockResolvedValue({ data: {} });
  const user = await show(["manage_options"]);
  await user.click(screen.getByRole("button", { name: "Kırmızı pasifleştir" }));
  expect(api.PATCH).toHaveBeenCalledWith("/api/admin/option-values/{value_id}", {
    params: { path: { value_id: 10 } },
    body: { is_active: false },
  });
});

it("locks the code of a value a variant uses", async () => {
  const user = await show(["manage_options"]);
  await user.click(screen.getByRole("button", { name: "Kırmızı düzenle" }));
  expect((screen.getByLabelText("Kod") as HTMLInputElement).disabled).toBe(true);
});

it("shows no controls without manage_options", async () => {
  await show([]);
  expect(screen.queryByRole("button", { name: "Yeni değer" })).toBeNull();
  expect(screen.queryByRole("button", { name: /düzenle$/ })).toBeNull();
});
