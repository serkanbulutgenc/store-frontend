// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactNode, useState } from "react";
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

type Item = { key: number; name: string; status: string; submitter?: number; pending?: boolean };

const approvalRow = ({ key, status, submitter, pending = false }: Item) => ({
  id: key,
  status,
  has_pending_change: pending,
  submitted_by: submitter ? { id: submitter, name: "B" } : null,
  slug: `s${key}`,
  starts_at: null,
  ends_at: null,
  published_at: null,
});

type Search = { page: number; size: 10 };
const noop = () => {};

const lists = {
  Collections: {
    url: "/api/admin/collections",
    noun: "koleksiyon",
    id: (key: number): number | string => key,
    row: (i: Item) => ({ ...approvalRow(i), name: i.name, product_count: 1 }),
    screen: (me: Me, search: Search) => (
      <CollectionsScreen me={me} search={search} onSearchChange={noop} />
    ),
  },
  Banners: {
    url: "/api/admin/banners",
    noun: "banner",
    id: (key: number): number | string => key,
    row: (i: Item) => ({
      ...approvalRow(i),
      slot: "announcement",
      message: i.name,
      position: 0,
      category: null,
    }),
    screen: (me: Me, search: Search) => (
      <BannersScreen
        me={me}
        owner={me.permissions.includes("manage_banners")}
        search={search}
        onSearchChange={noop}
      />
    ),
  },
  "Campaign pages": {
    url: "/api/admin/campaign-pages",
    noun: "kampanya sayfası",
    id: (key: number): number | string => key,
    row: (i: Item) => ({ ...approvalRow(i), title: i.name, campaign: null }),
    screen: (me: Me, search: Search, status?: "draft") => (
      <CampaignPagesTab
        me={me}
        status={status}
        onStatusChange={noop}
        search={search}
        onSearchChange={noop}
      />
    ),
  },
  "Static pages": {
    url: "/api/admin/static-pages",
    noun: "sayfa",
    id: (key: number): number | string => `p${key}`,
    row: (i: Item) => ({
      page: `p${i.key}`,
      title: i.name,
      slug: `s${i.key}`,
      status: i.status,
      has_pending_change: i.pending ?? false,
      is_required: false,
      updated_at: "2026-06-01T00:00:00Z",
      published_at: null,
      version: null,
    }),
    screen: (me: Me, search: Search) => (
      <PagesScreen me={me} search={search} onSearchChange={noop} />
    ),
  },
};
type Name = keyof typeof lists;
const all = Object.keys(lists) as Name[];

/** What reading one item answers, by name of the list's detail path. */
let detail: (key: number) => object;
/** Changes what the screen is given, as a navigation would. */
let navigate: (next: { search?: Search; status?: "draft" }) => void;

function Harness({ list, me }: { list: (typeof lists)[Name]; me: Me }): ReactNode {
  const [props, setProps] = useState<{ search: Search; status?: "draft" }>({
    search: { page: 1, size: 10 },
  });
  navigate = (next) => setProps((old) => ({ ...old, ...next }));
  return list.screen(me, props.search, props.status);
}

async function show(name: Name, items: Item[], me: Me) {
  const list = lists[name];
  api.GET.mockImplementation(
    async (path: string, options?: { params?: { path?: Record<string, number> } }) => {
      const row: (item: Item) => object = list.row;
      if (path === list.url) return { data: items.map(row) };
      return { data: detail(Object.values(options?.params?.path ?? {})[0] as number) };
    },
  );
  const root = createRootRoute({ component: () => <Harness list={list} me={me} /> });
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

const box = (name: string) => screen.getByLabelText<HTMLInputElement>(`${name} seç`);
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const dialog = () => within(screen.getByRole("dialog"));
const confirm = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(dialog().getByRole("button", { name: "Onayla" }));
const selectAll = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByLabelText("Sayfadaki tümünü seç"));

/** The row under the one holding `name`'s tick box. */
const under = (name: string) => box(name).closest("tr")?.nextElementSibling?.textContent;

beforeEach(() => {
  detail = () => ({
    slot: "announcement",
    message: "x",
    image: null,
    products: [{ status: "published" }],
    pending_change: null,
  });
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
  vi.resetAllMocks();
});

describe.each(all)("%s batches", (name) => {
  const { url, noun, id } = lists[name];

  it("publishes the rows that can be, and keeps a failed one ticked with its reason", async () => {
    api.POST.mockResolvedValue({
      data: [
        { id: id(1), outcome: "ok" },
        { id: id(2), outcome: "failed", message: "Metin boş olamaz." },
      ],
    });
    const user = await show(
      name,
      [
        { key: 1, name: "Bir", status: "draft" },
        { key: 2, name: "İki", status: "unpublished" },
        { key: 3, name: "Üç", status: "published" },
      ],
      owner,
    );
    expect(screen.queryByText(/seçili/)).toBeNull();
    await selectAll(user);
    expect(screen.getByText(`3 ${noun} seçili`)).toBeTruthy();
    expect(button("Yayından kaldır (1/3)")).toBeTruthy();

    await user.click(button("Yayınla (2/3)"));
    expect(dialog().getByText(`2 ${noun} yayınlansın mı?`)).toBeTruthy();
    expect(api.POST).not.toHaveBeenCalled();
    await confirm(user);

    expect(api.POST).toHaveBeenCalledExactlyOnceWith(`${url}/bulk/publish`, {
      body: { ids: [id(1), id(2)] },
    });
    expect(toast.error).toHaveBeenCalledWith(`1 ${noun} yayınlandı. 1 ${noun} başarısız.`);
    expect(under("İki")).toBe("Metin boş olamaz.");
    expect(box("İki").checked).toBe(true);
    expect(box("Bir").checked).toBe(false);
  });

  it.each([
    ["Onaya gönder (1/3)", "submit", 1, "onaya gönderilsin", "onaya gönderildi"],
    ["Geri çek (1/3)", "withdraw", 2, "geri çekilsin", "geri çekildi"],
  ])("confirms Staff's %s batch", async (label, action, key, question, done) => {
    api.POST.mockResolvedValue({ data: [{ id: id(key), outcome: "ok" }] });
    const user = await show(
      name,
      [
        { key: 1, name: "Bir", status: "draft" },
        { key: 2, name: "İki", status: "pending_approval", submitter: staff.id },
        { key: 3, name: "Üç", status: "published" },
      ],
      staff,
    );
    await selectAll(user);
    expect(screen.queryByRole("button", { name: /Yayınla|Yayından kaldır/ })).toBeNull();

    await user.click(button(label));
    expect(dialog().getByText(`1 ${noun} ${question} mı?`)).toBeTruthy();
    expect(api.POST).not.toHaveBeenCalled();
    await confirm(user);

    expect(api.POST).toHaveBeenCalledExactlyOnceWith(`${url}/bulk/${action}`, {
      body: { ids: [id(key)] },
    });
    expect(toast.success).toHaveBeenCalledWith(`1 ${noun} ${done}.`);
  });

  it("takes live ones down", async () => {
    api.POST.mockResolvedValue({ data: [{ id: id(1), outcome: "ok" }] });
    const user = await show(name, [{ key: 1, name: "Bir", status: "published" }], owner);
    await user.click(box("Bir"));
    await user.click(button("Yayından kaldır (1/1)"));
    expect(dialog().getByText(`1 ${noun} yayından kaldırılsın mı?`)).toBeTruthy();
    await confirm(user);
    expect(api.POST).toHaveBeenCalledExactlyOnceWith(`${url}/bulk/unpublish`, {
      body: { ids: [id(1)] },
    });
  });

  it("forgets the ticks when the list's page size changes", async () => {
    const user = await show(name, [{ key: 1, name: "Bir", status: "draft" }], owner);
    await user.click(box("Bir"));
    act(() => navigate({ search: { page: 1, size: 25 as 10 } }));
    expect(box("Bir").checked).toBe(false);
  });
});

describe("Campaign page ticks", () => {
  it("go when the status filter changes", async () => {
    const user = await show("Campaign pages", [{ key: 1, name: "Bir", status: "draft" }], owner);
    await user.click(box("Bir"));
    act(() => navigate({ status: "draft" }));
    // The filtered list loads first.
    await vi.waitFor(() => expect(box("Bir").checked).toBe(false));
  });
});

describe("publishing Banners in a batch", () => {
  const rows: Item[] = [
    { key: 1, name: "Bir", status: "draft" },
    { key: 2, name: "İki", status: "draft" },
    { key: 3, name: "Üç", status: "draft" },
  ];
  const whole = { slot: "announcement", message: "x", image: null };

  async function publishAll(results: object[]) {
    api.POST.mockResolvedValue({ data: results });
    const user = await show("Banners", rows, owner);
    await selectAll(user);
    await user.click(button("Yayınla (3/3)"));
    await confirm(user);
    return user;
  }

  it("publishes every one and says under each row what is wrong with it", async () => {
    detail = (key) =>
      ({
        1: { slot: "announcement", message: "", image: null },
        2: { slot: "category_top", message: "", image: { alt_text: " " } },
      })[key] ?? whole;
    await publishAll([1, 2, 3].map((id) => ({ id, outcome: "ok" })));

    expect(api.POST).toHaveBeenCalledExactlyOnceWith("/api/admin/banners/bulk/publish", {
      body: { ids: [1, 2, 3] },
    });
    const row = (name: string) => within(box(name).closest("tr") as HTMLElement);
    expect(
      await row("Bir").findByText("Mağazada görünmesi için eksik: Duyuru mesajı yok."),
    ).toBeTruthy();
    expect(await row("İki").findByText(/alternatif metni yok/)).toBeTruthy();
    expect(row("Üç").queryByRole("alert")).toBeNull();
    expect(box("Bir").checked).toBe(false);
  });

  it("reads only what was published, and says when one cannot be checked", async () => {
    detail = (key) => {
      if (key === 2) throw new ApiError(500, "x", "Sunucu hatası.");
      return { slot: "announcement", message: "", image: null };
    };
    await publishAll([
      { id: 1, outcome: "failed", message: "Olmadı." },
      { id: 2, outcome: "ok" },
      { id: 3, outcome: "ok" },
    ]);
    expect(await screen.findByText("Banner kontrol edilemedi: Sunucu hatası.")).toBeTruthy();
    expect(api.GET).not.toHaveBeenCalledWith("/api/admin/banners/{banner_id}", {
      params: { path: { banner_id: 1 } },
    });
  });

  it("drops the warnings when the list changes", async () => {
    detail = () => ({ slot: "announcement", message: "", image: null });
    await publishAll([{ id: 1, outcome: "ok" }]);
    await screen.findByText(/Duyuru mesajı yok/);
    act(() => navigate({ search: { page: 1, size: 25 as 10 } }));
    expect(screen.queryByText(/Duyuru mesajı yok/)).toBeNull();
  });
});

describe("publishing Collections in a batch", () => {
  it("says under a row when no Product would show", async () => {
    detail = (key) => ({
      products: [{ status: key === 1 ? "draft" : "published" }],
      pending_change: null,
    });
    api.POST.mockResolvedValue({ data: [1, 2].map((id) => ({ id, outcome: "ok" })) });
    const user = await show(
      "Collections",
      [
        { key: 1, name: "Bir", status: "draft" },
        { key: 2, name: "İki", status: "draft" },
      ],
      owner,
    );
    await selectAll(user);
    await user.click(button("Yayınla (2/2)"));
    await confirm(user);
    const row = (name: string) => within(box(name).closest("tr") as HTMLElement);
    expect(await row("Bir").findByText(EMPTY_WARNING)).toBeTruthy();
    expect(row("İki").queryByRole("alert")).toBeNull();
  });
});
