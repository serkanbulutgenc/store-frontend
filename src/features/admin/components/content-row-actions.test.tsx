// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import type { Me } from "@/lib/api/me";
import { BannersScreen } from "../banners/banners-screen";
import { CampaignPagesTab } from "../campaign-pages/campaign-pages-screen";
import { CollectionsScreen } from "../collections/collections-screen";
import { EMPTY_WARNING } from "../collections/rules";
import { PagesScreen } from "../pages/pages-screen";

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), DELETE: vi.fn() }));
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
const KINDS = ["collections", "banners", "campaign_pages", "static_pages"];
const owner = who(KINDS.flatMap((k) => [`edit_${k}`, `manage_${k}`]));
const staff = who(KINDS.map((k) => `edit_${k}`));

type State = { status: string; pending?: boolean; submitter?: number; required?: boolean };

const approvalRow = ({ status, pending = false, submitter }: State) => ({
  id: 7,
  status,
  has_pending_change: pending,
  submitted_by: submitter ? { id: submitter, name: "B" } : null,
  slug: "yaz",
  starts_at: null,
  ends_at: null,
  published_at: null,
});

/** One row per list, named "Yaz", and how that list is shown and which endpoints it calls. */
const lists = {
  Collections: {
    base: "/api/admin/collections/{collection_id}",
    path: { collection_id: 7 },
    editor: "/admin/collections/7",
    row: (s: State) => ({ ...approvalRow(s), name: "Yaz", product_count: 1 }),
    screen: (me: Me) => <CollectionsScreen me={me} search={{}} onSearchChange={() => {}} />,
  },
  Banners: {
    base: "/api/admin/banners/{banner_id}",
    path: { banner_id: 7 },
    editor: "/admin/banners/7",
    row: (s: State) => ({
      ...approvalRow(s),
      slot: "announcement",
      message: "Yaz",
      position: 0,
      category: null,
    }),
    screen: (me: Me) => (
      <BannersScreen
        me={me}
        owner={me.permissions.includes("manage_banners")}
        search={{}}
        onSearchChange={() => {}}
      />
    ),
  },
  "Campaign pages": {
    base: "/api/admin/campaign-pages/{page_id}",
    path: { page_id: 7 },
    editor: "/admin/campaign-pages/7",
    row: (s: State) => ({ ...approvalRow(s), title: "Yaz", campaign: null }),
    screen: (me: Me) => <CampaignPagesTab me={me} status={undefined} onStatusChange={() => {}} />,
  },
  "Static pages": {
    base: "/api/admin/static-pages/{page}",
    path: { page: "yaz" },
    editor: "/admin/pages/yaz",
    row: ({ status, pending = false, required = false }: State) => ({
      page: "yaz",
      title: "Yaz",
      slug: "yaz",
      status,
      has_pending_change: pending,
      is_required: required,
      updated_at: "2026-06-01T00:00:00Z",
      published_at: null,
      version: null,
    }),
    screen: (me: Me) => <PagesScreen me={me} />,
  },
};
type Name = keyof typeof lists;
const all = Object.keys(lists) as Name[];

let products: { status: string }[] = [];
let pendingProducts: { status: string }[] | null = null;
let banner: { slot: string; message: string; image: { alt_text: string } | null };
const detailGets = (base = "/api/admin/collections/{collection_id}") =>
  api.GET.mock.calls.filter(([path]) => path === base).length;

async function show(name: Name, state: State, me: Me) {
  const details: Record<string, () => object> = {
    "/api/admin/collections/{collection_id}": () => ({
      products,
      pending_change: pendingProducts && { products: pendingProducts },
      image: null,
    }),
    "/api/admin/banners/{banner_id}": () => banner,
  };
  api.GET.mockImplementation(async (path: string) => ({
    data: details[path]?.() ?? [lists[name].row(state)],
  }));
  const root = createRootRoute({ component: (): ReactNode => lists[name].screen(me) });
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByRole("table");
  return userEvent.setup();
}

type User = ReturnType<typeof userEvent.setup>;
const trigger = () => screen.queryByRole("button", { name: "Yaz işlemleri" });
async function offered(user: User) {
  const button = trigger();
  if (!button) return [];
  await user.click(button);
  return screen.getAllByRole("menuitem").map((i) => i.textContent);
}
async function choose(user: User, label: string) {
  await user.click(screen.getByRole("button", { name: "Yaz işlemleri" }));
  await user.click(screen.getByRole("menuitem", { name: label }));
}
const dialog = () => within(screen.getByRole("dialog"));
const confirmButton = () => dialog().getByRole("button", { name: "Onayla" }) as HTMLButtonElement;
async function confirm(user: User) {
  await vi.waitFor(() => expect(confirmButton().disabled).toBe(false));
  await user.click(confirmButton());
}
const posted = (name: Name, action: string) =>
  expect(api.POST).toHaveBeenCalledExactlyOnceWith(`${lists[name].base}/${action}`, {
    params: { path: lists[name].path },
  });

beforeEach(() => {
  products = [{ status: "published" }];
  pendingProducts = null;
  banner = { slot: "announcement", message: "Yaz", image: null };
  api.POST.mockResolvedValue({ data: {} });
  api.DELETE.mockResolvedValue({});
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe.each(all)("%s row actions", (name) => {
  it.each([
    ["draft", "Yayınla", "publish"],
    ["unpublished", "Yayınla", "publish"],
    ["published", "Yayından kaldır", "unpublish"],
  ])("confirms the Owner's move on a %s row", async (status, label, action) => {
    const user = await show(name, { status }, owner);
    expect(await offered(user)).toEqual([label]);
    await user.click(screen.getByRole("menuitem", { name: label }));
    expect(api.POST).not.toHaveBeenCalled();
    await confirm(user);
    posted(name, action);
    expect(toast.success).toHaveBeenCalledOnce();
  });

  it("does nothing when the confirmation is dismissed", async () => {
    const user = await show(name, { status: "published" }, owner);
    await choose(user, "Yayından kaldır");
    await user.click(dialog().getByRole("button", { name: "Vazgeç" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(api.POST).not.toHaveBeenCalled();
  });

  it("offers the Owner nothing while a change is pending", async () => {
    const user = await show(name, { status: "published", pending: true }, owner);
    expect(await offered(user)).toEqual([]);
  });

  it.each(["published", "unpublished"])("offers Staff nothing on a %s row", async (status) => {
    const user = await show(name, { status }, staff);
    expect(await offered(user)).toEqual([]);
  });

  it.each([
    ["draft", "Onaya gönder", "submit"],
    ["pending_approval", "Geri çek", "withdraw"],
  ])("runs Staff's move on a %s row at once", async (status, label, action) => {
    const user = await show(name, { status, submitter: staff.id }, staff);
    expect(await offered(user)).toEqual([label]);
    await user.click(screen.getByRole("menuitem", { name: label }));
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
    posted(name, action);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows why an immediate action was refused", async () => {
    api.POST.mockRejectedValue(new ApiError(422, "x", "Önce metin yazın."));
    const user = await show(name, { status: "draft" }, staff);
    await choose(user, "Onaya gönder");
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith("Önce metin yazın."));
  });

  it("shows why a confirmed action was refused", async () => {
    api.POST.mockRejectedValue(new ApiError(422, "x", "Görsel eksik."));
    const user = await show(name, { status: "draft" }, owner);
    await choose(user, "Yayınla");
    await confirm(user);
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith("Görsel eksik."));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("keeps the edit link", async () => {
    await show(name, { status: "draft" }, owner);
    const link = screen.getByRole("link", { name: "Yaz düzenle" });
    expect(link.getAttribute("href")).toBe(lists[name].editor);
  });
});

describe.each(["Collections", "Banners", "Campaign pages"] as const)("%s submitter", (name) => {
  it("offers no withdraw to Staff who did not send it", async () => {
    const user = await show(name, { status: "pending_approval", submitter: 99 }, staff);
    expect(await offered(user)).toEqual([]);
  });

  it("leaves the decision on a submission to the editor and the queue", async () => {
    const user = await show(name, { status: "pending_approval", submitter: 99 }, owner);
    expect(await offered(user)).toEqual([]);
  });
});

describe("Required Static pages", () => {
  it("cannot be taken down", async () => {
    const user = await show("Static pages", { status: "published", required: true }, owner);
    expect(await offered(user)).toEqual([]);
  });
});

describe("publishing a Collection", () => {
  it("reads the Collection only once the confirmation opens", async () => {
    const user = await show("Collections", { status: "draft" }, owner);
    expect(detailGets()).toBe(0);
    await choose(user, "Yayınla");
    await vi.waitFor(() => expect(confirmButton().disabled).toBe(false));
    expect(detailGets()).toBe(1);
    expect(screen.queryByText(EMPTY_WARNING)).toBeNull();
  });

  it("warns when no Product would show", async () => {
    products = [{ status: "draft" }];
    const user = await show("Collections", { status: "draft" }, owner);
    await choose(user, "Yayınla");
    expect(await dialog().findByText(EMPTY_WARNING)).toBeTruthy();
    await confirm(user);
    posted("Collections", "publish");
  });

  it("judges the pending change's Products when there is one", async () => {
    pendingProducts = [];
    const user = await show("Collections", { status: "unpublished" }, owner);
    await choose(user, "Yayınla");
    expect(await dialog().findByText(EMPTY_WARNING)).toBeTruthy();
  });

  it("says so when the Products cannot be read", async () => {
    const user = await show("Collections", { status: "draft" }, owner);
    api.GET.mockRejectedValue(new ApiError(500, "x", "Sunucu hatası."));
    await choose(user, "Yayınla");
    expect(await dialog().findByText(/kontrol edilemedi.*Sunucu hatası\./)).toBeTruthy();
    expect(confirmButton().disabled).toBe(false);
  });
});

describe("publishing a Banner", () => {
  const detail = "/api/admin/banners/{banner_id}";
  const MISSING = /Mağazada görünmesi için eksik:/;
  const NO_ALT = /alternatif metni yok/;

  it("reads the Banner only once the confirmation opens, and says nothing when it is whole", async () => {
    const user = await show("Banners", { status: "draft" }, owner);
    expect(detailGets(detail)).toBe(0);
    await choose(user, "Yayınla");
    await vi.waitFor(() => expect(confirmButton().disabled).toBe(false));
    expect(detailGets(detail)).toBe(1);
    expect(dialog().queryByRole("alert")).toBeNull();
  });

  it.each([
    ["announcement", "Duyuru mesajı yok."],
    ["category_top", "Görsel yüklenmemiş."],
  ])("warns about an incomplete %s Banner without blocking", async (slot, what) => {
    banner = { slot, message: "", image: null };
    const user = await show("Banners", { status: "draft" }, owner);
    await choose(user, "Yayınla");
    expect(await dialog().findByText(`Mağazada görünmesi için eksik: ${what}`)).toBeTruthy();
    await confirm(user);
    posted("Banners", "publish");
  });

  it("warns about a missing alt text", async () => {
    banner = { slot: "category_top", message: "", image: { alt_text: " " } };
    const user = await show("Banners", { status: "unpublished" }, owner);
    await choose(user, "Yayınla");
    expect(await dialog().findByText(NO_ALT)).toBeTruthy();
    expect(dialog().queryByText(MISSING)).toBeNull();
  });

  it("says so when the Banner cannot be read", async () => {
    const user = await show("Banners", { status: "draft" }, owner);
    api.GET.mockRejectedValue(new ApiError(500, "x", "Sunucu hatası."));
    await choose(user, "Yayınla");
    expect(await dialog().findByText(/kontrol edilemedi.*Sunucu hatası\./)).toBeTruthy();
    expect(confirmButton().disabled).toBe(false);
  });

  it("reads nothing to take a Banner down", async () => {
    banner = { slot: "category_top", message: "", image: null };
    const user = await show("Banners", { status: "published" }, owner);
    await choose(user, "Yayından kaldır");
    expect(detailGets(detail)).toBe(0);
    expect(dialog().queryByRole("alert")).toBeNull();
  });
});

describe("Banner delete", () => {
  it("still deletes from the row", async () => {
    const user = await show("Banners", { status: "draft" }, owner);
    await user.click(screen.getByRole("button", { name: /^Sil\s*Yaz$/ }));
    await user.click(dialog().getByRole("button", { name: "Sil" }));
    expect(api.DELETE).toHaveBeenCalledExactlyOnceWith("/api/admin/banners/{banner_id}", {
      params: { path: { banner_id: 7 } },
    });
  });
});
