// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Me } from "@/lib/api/me";
import type { ProductOut } from "../queries";
import { GeneralFields, useProductForm } from "./product-form";

const api = vi.hoisted(() => ({ GET: vi.fn(), PATCH: vi.fn(), POST: vi.fn() }));
vi.mock("@/lib/api/clients", () => ({ adminApi: api }));
vi.mock("@tanstack/react-router", () => ({ useBlocker: vi.fn(), Link: () => null }));

const me: Me = {
  id: 1,
  email: "a@b.c",
  name: "A",
  role: "staff",
  permissions: ["manage_products"],
  mfa_required: false,
  mfa_enrolled: true,
};

const giyim = { id: 1, name: "Giyim", default_gender: "female", default_age_group: null };

const product = (extra: object) =>
  ({
    id: 7,
    title: "Elbise",
    slug: "elbise",
    category: { id: 4, name: "Elbise" },
    brand: null,
    product_class: giyim,
    shelf_price: "199.90",
    old_price: null,
    kdv_rate: "10.00",
    low_stock_threshold: 2,
    desi: null,
    description: "",
    size_guide: null,
    fit_note: "",
    gender: "female",
    gender_inherited: true,
    age_group: null,
    age_group_inherited: true,
    keep_out_of_google: false,
    ...extra,
  }) as unknown as ProductOut;

function Harness({ value }: { value: ProductOut }) {
  const form = useProductForm({ product: value, me });
  return (
    <>
      <GeneralFields form={form} me={me} product={value} />
      <button type="button" onClick={() => form.handleSubmit()}>
        Kaydet
      </button>
    </>
  );
}

async function show(value: ProductOut) {
  api.GET.mockImplementation(async (url: string) => ({
    data: url.includes("product-classes") ? [giyim] : [],
  }));
  api.PATCH.mockResolvedValue({ data: value });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Suspense>
        <Harness value={value} />
      </Suspense>
    </QueryClientProvider>,
  );
  await screen.findByLabelText("Cinsiyet");
  return userEvent.setup();
}

const select = (label: string) => screen.getByLabelText(label) as HTMLSelectElement;
const shown = (label: string) => select(label).selectedOptions[0]?.textContent;

async function saved(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Kaydet" }));
  await waitFor(() => expect(api.PATCH).toHaveBeenCalled());
  return api.PATCH.mock.calls[0]?.[1].body;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Product gender and age group", () => {
  it("names what the class gives when the Product has no override", async () => {
    await show(product({}));
    expect(shown("Cinsiyet")).toBe("Sınıf varsayılanı (Kadın)");
    expect(shown("Yaş grubu")).toBe("Sınıf varsayılanı (yok)");
  });

  it("sends a chosen override", async () => {
    const user = await show(product({}));
    await user.selectOptions(select("Cinsiyet"), "Unisex");
    await user.selectOptions(select("Yaş grubu"), "Çocuk");
    expect(await saved(user)).toMatchObject({ gender: "unisex", age_group: "kids" });
  });

  it("shows an override and sends null when it is cleared", async () => {
    const user = await show(product({ gender: "male", gender_inherited: false }));
    expect(shown("Cinsiyet")).toBe("Erkek");
    await user.selectOptions(select("Cinsiyet"), "");
    expect(await saved(user)).toMatchObject({ gender: null, age_group: null });
  });
});
