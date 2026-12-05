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
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Me } from "@/lib/api/me";
import { InboxScreen } from "./inbox-screen";
import type { ThreadSummary } from "./queries";

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), PATCH: vi.fn() }));
vi.mock("@/lib/api/clients", () => ({ adminApi: api, storeApi: api }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const me: Me = {
  id: 1,
  email: "a@b.c",
  name: "A",
  role: "staff",
  permissions: ["edit_contact"],
  mfa_required: false,
  mfa_enrolled: true,
};
const thread = (id: number, name: string, over: Partial<ThreadSummary> = {}): ThreadSummary => ({
  id,
  category: "Sipariş",
  name,
  email: `${id}@b.c`,
  order_number: "",
  status: "new",
  assignee: null,
  created_at: "2026-12-01T10:00:00Z",
  last_activity_at: "2026-12-01T10:00:00Z",
  anonymised: false,
  snippet: "Merhaba",
  pending_reply_count: 0,
  ...over,
});
const other = { id: 2, name: "Başkası" };
const rows = [
  thread(10, "Ayşe"),
  thread(11, "Banu", { status: "answered", assignee: other }),
  thread(12, "Ceren", { assignee: { id: me.id, name: me.name } }),
];

async function show() {
  api.GET.mockImplementation(async (path: string) => ({
    data: path.endsWith("categories") ? [] : { items: rows, total: rows.length },
  }));
  const root = createRootRoute({
    component: () => (
      <InboxScreen search={{ page: 1, size: 25 }} me={me} onSearchChange={() => {}} />
    ),
  });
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

type User = Awaited<ReturnType<typeof show>>;
const box = (name: string) => screen.getByLabelText<HTMLInputElement>(`${name} seç`);
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const dialog = () => within(screen.getByRole("dialog"));
const confirm = (user: User) => user.click(dialog().getByRole("button", { name: "Onayla" }));
const menu = async (user: User, name: string) => {
  await user.click(button(`${name} işlemleri`));
  return screen.getAllByRole("menuitem").map((i) => i.textContent);
};
const tickAll = (user: User) => user.click(screen.getByLabelText("Sayfadaki tümünü seç"));

beforeEach(() => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  api.PATCH.mockResolvedValue({ data: {} });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("InboxScreen row menu", () => {
  it("offers only the moves that change the thread", async () => {
    const user = await show();
    expect(await menu(user, "Banu #11")).toEqual([
      "Bana ata",
      "Durum: Yeni",
      "Durum: Devam ediyor",
    ]);
    await user.keyboard("{Escape}");
    expect(await menu(user, "Ceren #12")).toEqual(["Durum: Devam ediyor", "Durum: Yanıtlandı"]);
  });

  it("sets the status and takes the thread at once, through the single endpoint", async () => {
    const user = await show();

    await menu(user, "Ayşe #10");
    await user.click(screen.getByRole("menuitem", { name: "Durum: Yanıtlandı" }));
    await menu(user, "Ayşe #10");
    await user.click(screen.getByRole("menuitem", { name: "Bana ata" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(api.PATCH.mock.calls.map(([path, o]) => [path, o.params.path, o.body])).toEqual([
      ["/api/admin/contact-threads/{thread_id}", { thread_id: 10 }, { status: "answered" }],
      ["/api/admin/contact-threads/{thread_id}", { thread_id: 10 }, { assignee_id: me.id }],
    ]);
    expect(toast.success).toHaveBeenCalledWith("Durum güncellendi.");
    expect(toast.success).toHaveBeenCalledWith("Yazışma size atandı.");
  });

  it("says why a row action failed", async () => {
    api.PATCH.mockRejectedValue(new Error("Bu kişiye yazışma atanamaz."));
    const user = await show();
    await menu(user, "Ayşe #10");
    await user.click(screen.getByRole("menuitem", { name: "Bana ata" }));
    expect(toast.error).toHaveBeenCalledWith("Bu kişiye yazışma atanamaz.");
  });
});

describe("InboxScreen batches", () => {
  it("counts the ticked threads each move would change", async () => {
    const user = await show();
    await tickAll(user);
    for (const name of [
      "Bana ata (2/3)",
      "Durum: Yeni (1/3)",
      "Durum: Devam ediyor (3/3)",
      "Durum: Yanıtlandı (2/3)",
    ])
      expect(button(name)).toBeTruthy();
  });

  it("confirms a status batch, then keeps the failed thread ticked with its reason", async () => {
    api.POST.mockResolvedValue({
      data: [
        { id: 10, outcome: "ok" },
        { id: 12, outcome: "failed", message: "Kayıt bulunamadı." },
      ],
    });
    const user = await show();
    await tickAll(user);

    await user.click(button("Durum: Yanıtlandı (2/3)"));
    expect(dialog().getByText("2 yazışmanın durumu “Yanıtlandı” yapılsın mı?")).toBeTruthy();
    expect(api.POST).not.toHaveBeenCalled();
    await confirm(user);

    expect(api.POST).toHaveBeenCalledWith("/api/admin/contact-threads/bulk/status", {
      body: { ids: [10, 12], status: "answered" },
    });
    expect(toast.error).toHaveBeenCalledWith(
      "1 yazışma “Yanıtlandı” durumuna alındı. 1 yazışma başarısız.",
    );
    expect(await screen.findByText("Kayıt bulunamadı.")).toBeTruthy();
    expect(box("Ceren #12").checked).toBe(true);
    expect(box("Ayşe #10").checked).toBe(false);
    expect(box("Banu #11").checked).toBe(false);
  });

  it("warns that assigning to me takes threads over from others", async () => {
    api.POST.mockResolvedValue({
      data: [
        { id: 10, outcome: "ok" },
        { id: 11, outcome: "ok" },
      ],
    });
    const user = await show();
    await tickAll(user);

    await user.click(button("Bana ata (2/3)"));
    expect(
      dialog().getByText(
        "2 yazışma size atansın mı? 1 tanesi başkasına atanmış; atamayı siz devralacaksınız.",
      ),
    ).toBeTruthy();
    await confirm(user);

    expect(api.POST).toHaveBeenCalledWith("/api/admin/contact-threads/bulk/assign-to-me", {
      body: { ids: [10, 11] },
    });
    expect(toast.success).toHaveBeenCalledWith("2 yazışma size atandı.");
  });

  it("does not mention taking over when nobody else holds them", async () => {
    const user = await show();
    await user.click(box("Ayşe #10"));
    await user.click(button("Bana ata (1/1)"));
    expect(dialog().getByText("1 yazışma size atansın mı?")).toBeTruthy();
  });
});
