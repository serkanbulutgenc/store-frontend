// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Suspense } from "react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import type { Me } from "@/lib/api/me";
import type { ProductOut, VariantOut } from "../queries";
import { VariantMatrixDialog } from "./variant-matrix-dialog";
import { VariantsSection } from "./variants-section";

vi.mock("@/lib/api/clients", () => ({ adminApi: { GET: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));

const me = {
  id: 1,
  email: "a@b.c",
  name: "A",
  role: "staff",
  permissions: ["manage_products"],
  mfa_required: false,
  mfa_enrolled: true,
} as Me;

const value = (id: number, name: string, hex: string | null = null) => ({
  id,
  name,
  hex_code: hex,
  is_active: true,
});
const options = [
  {
    id: 1,
    name: "Renk",
    meaning: "colour",
    changes_photos: true,
    values: [value(10, "Siyah", "#000000"), value(11, "Kırmızı", "#ff0000")],
  },
  {
    id: 3,
    name: "Kumaş",
    meaning: "material",
    changes_photos: false,
    values: [value(30, "Pamuk"), value(31, "Keten")],
  },
];

const variant = {
  id: 5,
  sku: "SKU-1",
  barcode: null,
  barcode_is_valid_gtin: null,
  colour: null,
  size: "",
  options: [
    {
      option_id: 1,
      value_id: 10,
      name: "Renk",
      value: "Siyah",
      meaning: "colour",
      hex_code: "#000000",
    },
    {
      option_id: 3,
      value_id: 31,
      name: "Kumaş",
      value: "Keten",
      meaning: "material",
      hex_code: null,
    },
  ],
  price_override: null,
  stock: { on_hand: 3, allocated: 0, waiting: 0 },
  is_low_stock: false,
} as unknown as VariantOut;

const product = {
  id: 9,
  title: "Gömlek",
  variants: [variant],
  product_class: { name: "Gömlek", options },
} as unknown as ProductOut;

const wrap = (ui: React.ReactNode) => (
  <QueryClientProvider client={new QueryClient()}>
    <Suspense>{ui}</Suspense>
  </QueryClientProvider>
);

beforeAll(() => {
  // jsdom has no <dialog> modal API.
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute("open");
  };
});

afterEach(cleanup);

it("heads the Variants table with the class's Options and shows each Variant's values", () => {
  render(wrap(<VariantsSection product={product} me={me} />));
  const headers = screen.getAllByRole("columnheader").map((h) => h.textContent);
  expect(headers.slice(0, 2)).toEqual(["Renk", "Kumaş"]);
  const row = screen.getByText("SKU-1").closest("tr") as HTMLElement;
  expect(within(row).getByText("Siyah")).toBeTruthy();
  expect(within(row).getByText("Keten")).toBeTruthy();
});

it("asks for a value of each Option when adding a Variant", () => {
  render(wrap(<VariantsSection product={product} me={me} />));
  fireEvent.click(screen.getByRole("button", { name: "Varyant ekle" }));
  expect(screen.getByLabelText("Renk")).toBeTruthy();
  expect(screen.getByLabelText("Kumaş")).toBeTruthy();
});

it("counts the Variants a selection would make across every Option", () => {
  render(wrap(<VariantMatrixDialog product={product} open onClose={() => {}} />));
  expect(screen.getByText(/Her seçenekten en az bir değer seçin/)).toBeTruthy();
  for (const name of ["Siyah", "Kırmızı", "Pamuk", "Keten"]) {
    fireEvent.click(screen.getByLabelText(name));
  }
  // Four combinations; Siyah + Keten already exists.
  expect(screen.getByText("3 yeni varyant oluşturulacak, 1 mevcut atlanacak.")).toBeTruthy();
});
