// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { SourcesScreen } from "./sources-screen";

const api = vi.hoisted(() => ({ GET: vi.fn(), DELETE: vi.fn() }));
vi.mock("@/lib/api/clients", () => ({ adminApi: api }));

HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
};

const source = (id: number, name: string, shape: string, url = "") => ({
  id,
  name,
  shape,
  item_path: "/catalog/products/product",
  variant_path: "",
  group_field: "",
  mapping: {},
  url,
  fetch_every_minutes: null,
  linked_products: 0,
  last_scheduled_run: null,
  waiting_new: 0,
  updated_at: "2026-12-06T10:00:00Z",
});

async function show(sources: object[]) {
  api.GET.mockResolvedValue({ data: sources });
  const root = createRootRoute({
    component: () => (
      <Suspense>
        <SourcesScreen />
      </Suspense>
    ),
  });
  const routes = ["/admin/import-sources/new", "/admin/import-sources/$sourceId"].map((path) =>
    createRoute({ getParentRoute: () => root, path }),
  );
  const router = createRouter({
    routeTree: root.addChildren(routes),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { name: "XML kaynakları" });
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("XML sources list", () => {
  it("lists each source with its shape and a link to edit it", async () => {
    await show([source(3, "Tedarikçi A", "nested"), source(4, "Tedarikçi B", "flat")]);
    expect(screen.getByRole("link", { name: "Tedarikçi A" }).getAttribute("href")).toBe(
      "/admin/import-sources/3",
    );
    expect(screen.getByText("İç içe")).toBeTruthy();
    expect(screen.getByText("Düz")).toBeTruthy();
  });

  it("shows only the host of an address, never its token", async () => {
    await show([
      source(3, "Tedarikçi A", "nested", "https://sup.example/export/f.xml?token=s3cr3t"),
      source(4, "Tedarikçi B", "flat"),
    ]);
    expect(screen.getByText("sup.example")).toBeTruthy();
    expect(document.body.textContent).not.toContain("s3cr3t");
    expect(document.body.textContent).not.toContain("export/f.xml");
  });

  it("shows each source's schedule and the result of its last scheduled fetch", async () => {
    await show([
      {
        ...source(3, "Tedarikçi A", "nested", "https://sup.example/f.xml"),
        fetch_every_minutes: 360,
        last_scheduled_run: { id: 9, status: "stopped", created_at: "2026-12-07T04:05:00Z" },
      },
      source(4, "Tedarikçi B", "flat"),
    ]);
    expect(screen.getByText("6 saatte bir")).toBeTruthy();
    expect(screen.getByText("Güvenlik freni durdurdu")).toBeTruthy();
    expect(screen.getAllByText("Kapalı").length).toBe(1);
  });

  it("deletes a source only after a confirmation that says what goes", async () => {
    const user = userEvent.setup();
    api.DELETE.mockResolvedValue({});
    await show([{ ...source(3, "Tedarikçi A", "nested"), linked_products: 5 }]);
    await user.click(screen.getByRole("button", { name: "Tedarikçi A sil" }));
    expect(document.body.textContent).toContain("5 ürünle bağı");
    expect(document.body.textContent).toContain("barkodu olmayanlar ikinci kez oluşturulur");
    expect(api.DELETE).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Sil" }));
    expect(api.DELETE).toHaveBeenCalledWith("/api/admin/import-sources/{source_id}", {
      params: { path: { source_id: 3 } },
    });
  });

  it("stays open with the reason when the delete is refused", async () => {
    const user = userEvent.setup();
    api.DELETE.mockRejectedValue(
      new ApiError(409, "import_running", "Bu kaynağın bir içe aktarması sürüyor."),
    );
    await show([source(3, "Tedarikçi A", "nested")]);
    await user.click(screen.getByRole("button", { name: "Tedarikçi A sil" }));
    await user.click(screen.getByRole("button", { name: "Sil" }));
    expect((await screen.findByRole("alert")).textContent).toContain("sürüyor");
  });

  it("offers a new source, also when there are none", async () => {
    await show([]);
    expect(screen.getByText("Henüz XML kaynağı yok.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Yeni kaynak" }).getAttribute("href")).toBe(
      "/admin/import-sources/new",
    );
  });
});
