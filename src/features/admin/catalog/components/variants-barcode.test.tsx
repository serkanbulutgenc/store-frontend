// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { Suspense } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Me } from "@/lib/api/me";
import type { ProductOut, VariantOut } from "../queries";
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

const variant = (size: string, barcode: string | null, valid: boolean | null) =>
  ({
    id: size.charCodeAt(0),
    sku: `SKU-${size}`,
    barcode,
    barcode_is_valid_gtin: valid,
    colour: { id: 1, name: "Siyah", hex_code: "#000000" },
    size,
    options: [],
    price_override: null,
    stock: { on_hand: 3, allocated: 0, waiting: 0 },
    is_low_stock: false,
  }) as unknown as VariantOut;

function show(...variants: VariantOut[]) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Suspense>
        <VariantsSection
          product={{ variants, product_class: { options: [] } } as unknown as ProductOut}
          me={me}
        />
      </Suspense>
    </QueryClientProvider>,
  );
}

afterEach(cleanup);

describe("Variants table barcode warning", () => {
  it("warns beside a barcode that is not a valid GTIN, and keeps showing it", () => {
    show(variant("M", "RAF-12", false));
    expect(screen.getByText("RAF-12")).toBeTruthy();
    expect(screen.getByText("Geçerli GTIN değil")).toBeTruthy();
  });

  it("says nothing for a valid barcode or none", () => {
    show(variant("S", "4006381333931", true), variant("L", null, null));
    expect(screen.getByText("4006381333931")).toBeTruthy();
    expect(screen.queryByText("Geçerli GTIN değil")).toBeNull();
  });
});
