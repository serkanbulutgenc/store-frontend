// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { XmlImportScreen } from "./xml-import-screen";

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), PATCH: vi.fn() }));
vi.mock("@/lib/api/clients", () => ({ adminApi: api }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a href="/x">{children}</a>,
}));

const SOURCE = {
  id: 7,
  name: "Tedarikçi A",
  stock_mode: "theirs",
  category_matches: { "Kadın > Elbise": { category: 1, product_class: null } },
  option_matches: {},
};
const CATEGORIES = [
  { id: 1, name: "Elbise", parent_id: null, slug: "elbise" },
  { id: 2, name: "Gömlek", parent_id: null, slug: "gomlek" },
];
const OPTIONS = [
  {
    id: 1,
    name: "Renk",
    meaning: "colour",
    class_count: 1,
    values: [
      { id: 5, name: "Kırmızı", code: "KRM", hex_code: "#FF0000", is_active: true },
      { id: 6, name: "Mavi", code: "MAV", hex_code: "#0000FF", is_active: true },
      { id: 7, name: "Eski", code: "ESK", hex_code: "#000000", is_active: false },
    ],
  },
  {
    id: 2,
    name: "Beden",
    meaning: "size",
    class_count: 1,
    values: [
      { id: 10, name: "S", code: "S", hex_code: null, is_active: true },
      { id: 11, name: "M", code: "M", hex_code: null, is_active: true },
    ],
  },
];
const CLASSES = [{ id: 4, name: "Giyim", sizes: ["S", "M", "L"] }];

const variant = (code: string, colour: string, size: string, stock: number | null) => ({
  code,
  value_ids: [5, 11],
  options: [colour, size],
  barcode: null,
  barcode_exists: false,
  file_stock: stock,
  stock_applies: false,
  price: null,
});
const planned = (over: Record<string, unknown>) => ({
  code: "P1",
  title: "Yazlık Elbise",
  status: "new",
  reasons: [],
  category: "Elbise",
  product_class: "Giyim",
  price: "199.90",
  brand: "Moda",
  brand_is_new: true,
  description: "",
  description_cut: false,
  photo_count: 0,
  changes: [],
  new_variants: [],
  missing_variants: [],
  variants: [variant("P1-K-M", "Kırmızı", "M", 5)],
  ...over,
});
const PREVIEW = {
  counts: { new: 2, linked: 0, update: 0, unchanged: 0, skipped: 1 },
  missing: [],
  brake: { tripped: false, reasons: [] },
  values: {
    categories: [{ value: "Erkek > Gömlek", count: 1, matched: false }],
    options: [
      {
        option_id: 1,
        name: "Renk",
        values: [
          { value: "Kırmızı", count: 2, matched: true },
          { value: "Lacivert", count: 1, matched: false },
        ],
      },
      {
        option_id: 2,
        name: "Beden",
        values: [{ value: "Medium", count: 2, matched: false }],
      },
    ],
  },
  items: [
    planned({ photo_count: 3 }),
    planned({ code: "P2", title: "Keten Gömlek", description_cut: true, price: "149.50" }),
    planned({
      code: "P3",
      title: "Pantolon",
      status: "skipped",
      reasons: ["Kategori eşlenmedi: Erkek > Gömlek."],
    }),
  ],
};
const RUN_DONE = {
  id: 11,
  status: "done",
  done: 2,
  total: 2,
  photos_done: 2,
  photos_total: 3,
  stopped_reasons: [],
  missing: [],
  created_at: "2026-12-07T10:00:00Z",
  finished_at: "2026-12-07T10:00:05Z",
  results: [
    {
      code: "P1",
      title: "Yazlık Elbise",
      outcome: "created",
      reason: "",
      photos: 2,
      photo_problems: ["https://sup.example/3.jpg: Dosya çok büyük."],
    },
    {
      code: "P2",
      title: "Keten Gömlek",
      outcome: "failed",
      reason: "Bu barkod zaten kullanılıyor.",
      photos: 0,
      photo_problems: [],
    },
  ],
};
let runState: Record<string, unknown> = {};
let previewState: Record<string, unknown> = {};
let sourceState: Record<string, unknown> = {};

function route(url: string) {
  if (url.endsWith("/categories")) return CATEGORIES;
  if (url.endsWith("/options")) return OPTIONS;
  if (url.endsWith("/product-classes")) return CLASSES;
  if (url.includes("/runs/")) return { ...RUN_DONE, ...runState };
  return { ...SOURCE, ...sourceState };
}

function mount() {
  api.GET.mockImplementation(async (url: string) => ({ data: route(url) }));
  api.PATCH.mockResolvedValue({ data: SOURCE });
  api.POST.mockImplementation(async (url: string) => ({
    data: url.endsWith("/runs")
      ? { ...RUN_DONE, status: "queued", results: [] }
      : { ...PREVIEW, ...previewState },
  }));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Suspense>
        <XmlImportScreen sourceId={7} />
      </Suspense>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

async function show() {
  const user = mount();
  await user.upload(
    await screen.findByLabelText("XML dosyası"),
    new File(["<a/>"], "tedarik.xml", { type: "text/xml" }),
  );
  await screen.findByText("Yazlık Elbise");
  return user;
}

const posted = (suffix: string) => api.POST.mock.calls.filter((c) => c[0].endsWith(suffix));
const sentForm = (suffix: string): FormData => {
  const init = posted(suffix)[0]?.[1] as { bodySerializer: () => FormData };
  return init.bodySerializer();
};
const row = (title: string) => screen.getByText(title).closest("tr") as HTMLElement;

beforeEach(() => {
  vi.clearAllMocks();
  runState = {};
  previewState = {};
  sourceState = {};
});
afterEach(cleanup);

describe("the preview", () => {
  it("sends the file and lists each item with its status, price and reason", async () => {
    await show();
    expect(posted("/preview")).toHaveLength(1);
    expect(within(row("Yazlık Elbise")).getByText("Yeni")).toBeTruthy();
    expect(within(row("Yazlık Elbise")).getByText(/199\.90/)).toBeTruthy();
    expect(within(row("Pantolon")).getByText("Atlanır")).toBeTruthy();
    expect(within(row("Pantolon")).getByText(/Kategori eşlenmedi/)).toBeTruthy();
  });

  it("flags a cut description and a new brand, and shows their stock as information", async () => {
    await show();
    expect(within(row("Keten Gömlek")).getByText(/Açıklama kısaltıldı/)).toBeTruthy();
    expect(within(row("Yazlık Elbise")).getByText(/Yeni marka: Moda/)).toBeTruthy();
    expect(within(row("Yazlık Elbise")).getByText(/Onların stoğu.*Kırmızı M: 5/)).toBeTruthy();
  });

  it("offers a checkbox only on items that can be brought in", async () => {
    await show();
    expect(within(row("Yazlık Elbise")).getByRole("checkbox")).toBeTruthy();
    expect(within(row("Pantolon")).queryByRole("checkbox")).toBeNull();
  });
});

describe("matching the file's values", () => {
  it("lists only the values that are not matched yet", async () => {
    await show();
    expect(screen.getByText(/Erkek > Gömlek/, { selector: "label" })).toBeTruthy();
    expect(screen.getByText(/Lacivert/, { selector: "label" })).toBeTruthy();
    expect(screen.queryByText(/Kırmızı/, { selector: "label" })).toBeNull();
    expect(screen.getByText(/Medium/, { selector: "label" })).toBeTruthy();
    expect(screen.queryByText(/Kadın > Elbise/)).toBeNull();
  });

  it("saves the picks together with the saved matches, then previews the file again", async () => {
    const user = await show();
    await user.selectOptions(screen.getByLabelText(/Kategori: Erkek > Gömlek/), "2");
    await user.selectOptions(screen.getByLabelText(/Renk: Lacivert/), "6");
    await user.selectOptions(screen.getByLabelText(/Beden: Medium/), "11");
    await user.click(screen.getByRole("button", { name: "Eşleşmeleri kaydet" }));
    await waitFor(() => expect(api.PATCH).toHaveBeenCalled());
    expect(api.PATCH.mock.calls[0]?.[1].body).toEqual({
      category_matches: {
        "Kadın > Elbise": { category: 1, product_class: null },
        "Erkek > Gömlek": { category: 2, product_class: null },
      },
      option_matches: { "1": { Lacivert: 6 }, "2": { Medium: 11 } },
    });
    await waitFor(() => expect(posted("/preview")).toHaveLength(2));
  });
});

describe("bringing items in", () => {
  it("starts with nothing ticked and cannot import until something is", async () => {
    await show();
    const button = screen.getByRole("button", { name: /^İçe aktar/ }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain("(0)");
  });

  it("select-all ticks what can be brought in and the import sends those codes", async () => {
    const user = await show();
    await user.click(screen.getByLabelText("Hepsini seç"));
    const button = screen.getByRole("button", { name: /^İçe aktar/ });
    expect(button.textContent).toContain("(2)");
    await user.click(button);
    await waitFor(() => expect(posted("/runs")).toHaveLength(1));
    const form = sentForm("/runs");
    expect(form.getAll("codes")).toEqual(["P1", "P2"]);
    expect((form.get("file") as File).name).toBe("tedarik.xml");
  });

  it("only the ticked item is sent when one is ticked", async () => {
    const user = await show();
    await user.click(within(row("Keten Gömlek")).getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /^İçe aktar/ }));
    await waitFor(() => expect(posted("/runs")).toHaveLength(1));
    const form = sentForm("/runs");
    expect(form.getAll("codes")).toEqual(["P2"]);
  });

  it("reports what happened to each item, with the reason for a failure", async () => {
    const user = await show();
    await user.click(screen.getByLabelText("Hepsini seç"));
    await user.click(screen.getByRole("button", { name: /^İçe aktar/ }));
    expect(await screen.findByText(/1 taslak olarak açıldı/)).toBeTruthy();
    expect(screen.getByText(/1 hata/)).toBeTruthy();
    expect(screen.getByText("Bu barkod zaten kullanılıyor.")).toBeTruthy();
  });
});

describe("photos", () => {
  it("says how many photos an item has in the file", async () => {
    await show();
    expect(within(row("Yazlık Elbise")).getByText("3 fotoğraf indirilecek")).toBeTruthy();
    expect(within(row("Keten Gömlek")).queryByText(/fotoğraf/)).toBeNull();
  });

  it("reports the photos stored and the ones that failed, with their reason", async () => {
    const user = await show();
    await user.click(screen.getByLabelText("Hepsini seç"));
    await user.click(screen.getByRole("button", { name: /^İçe aktar/ }));
    expect(await screen.findByText("2 fotoğraf eklendi")).toBeTruthy();
    expect(screen.getByText(/sup\.example\/3\.jpg: Dosya çok büyük\./)).toBeTruthy();
  });

  it("shows the photo progress once the items are done but photos are still coming", async () => {
    runState = { status: "running", results: [], photos_done: 1, photos_total: 3 };
    const user = await show();
    await user.click(screen.getByLabelText("Hepsini seç"));
    await user.click(screen.getByRole("button", { name: /^İçe aktar/ }));
    expect(await screen.findByText("Fotoğraflar indiriliyor… 1/3")).toBeTruthy();
  });
});

const change = (
  field: string,
  label: string,
  old: string | null,
  next: string,
  variant = null,
) => ({
  field,
  label,
  old,
  new: next,
  variant,
});

describe("a re-import", () => {
  const known = (over: Record<string, unknown>) =>
    planned({ code: "P1", title: "Yazlık Elbise", ...over });

  beforeEach(() => {
    previewState = {
      counts: { new: 1, linked: 0, update: 1, unchanged: 1, skipped: 0 },
      missing: [{ code: "P9", title: "Eski ürün" }],
      items: [
        known({
          status: "update",
          changes: [
            change("cost_price", "Maliyet fiyatı", "199.90", "210.00"),
            change("stock", "Stok", "5", "8", "P1-K-M" as never),
          ],
          new_variants: ["P1-K-XL"],
          missing_variants: ["P1-K-L"],
        }),
        known({
          code: "P2",
          title: "Keten Gömlek",
          status: "unchanged",
          reasons: ["Değişiklik yok."],
        }),
        known({ code: "P3", title: "Yeni Etek", status: "new" }),
      ],
    };
  });

  it("lists what an update would change, line by line", async () => {
    await show();
    const cells = within(row("Yazlık Elbise"));
    expect(cells.getByText("Güncellenir")).toBeTruthy();
    expect(cells.getByText("Maliyet fiyatı: 199.90 → 210.00")).toBeTruthy();
    expect(cells.getByText("Stok (P1-K-M): 5 → 8")).toBeTruthy();
  });

  it("says which variants are new or gone and that nothing is done about them", async () => {
    await show();
    const cells = within(row("Yazlık Elbise"));
    expect(cells.getByText(/Yeni varyant, eklenmez: P1-K-XL/)).toBeTruthy();
    expect(cells.getByText(/Dosyada olmayan varyant: P1-K-L/)).toBeTruthy();
  });

  it("ticks the updates up front, leaves new items unticked and gives unchanged ones no box", async () => {
    await show();
    expect((within(row("Yazlık Elbise")).getByRole("checkbox") as HTMLInputElement).checked).toBe(
      true,
    );
    expect((within(row("Yeni Etek")).getByRole("checkbox") as HTMLInputElement).checked).toBe(
      false,
    );
    expect(within(row("Keten Gömlek")).queryByRole("checkbox")).toBeNull();
    expect(screen.getByRole("button", { name: /^İçe aktar/ }).textContent).toContain("(1)");
  });

  it("starts the run with the ticked updates and nothing else", async () => {
    const user = await show();
    await user.click(screen.getByRole("button", { name: /^İçe aktar/ }));
    await waitFor(() => expect(posted("/runs")).toHaveLength(1));
    expect(sentForm("/runs").getAll("codes")).toEqual(["P1"]);
  });

  it("lists the items the file does not have and says they are left alone", async () => {
    await show();
    expect(screen.getByText(/Dosyada olmayan ürünler/)).toBeTruthy();
    expect(screen.getByText(/P9/)).toBeTruthy();
    expect(screen.getByText(/Eski ürün/)).toBeTruthy();
    expect(screen.getByText(/değiştirilmez/)).toBeTruthy();
  });

  it("counts the updates and unchanged items", async () => {
    await show();
    expect(screen.getByText(/Güncellenir 1/)).toBeTruthy();
    expect(screen.getByText(/Değişmedi 1/)).toBeTruthy();
  });

  it("shows the safety brake's reasons and lets nothing be imported while it is tripped", async () => {
    previewState = {
      ...previewState,
      brake: { tripped: true, reasons: ["Dosya boş: hiç ürün içermiyor."] },
    };
    await show();
    expect(screen.getByRole("alert").textContent).toContain("Dosya boş: hiç ürün içermiyor.");
    expect(screen.getByRole("alert").textContent).toContain("hiçbir şey");
    const button = screen.getByRole("button", { name: /^İçe aktar/ }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain("(0)");
    expect((screen.getByLabelText("Hepsini seç") as HTMLInputElement).disabled).toBe(true);
  });

  it("reports what an update changed and the items that were not in the file", async () => {
    runState = {
      results: [
        {
          code: "P1",
          title: "Yazlık Elbise",
          outcome: "updated",
          reason: "",
          photos: 0,
          photo_problems: [],
          updated: ["Maliyet fiyatı", "Stok (P1-K-M)"],
        },
      ],
      missing: [{ code: "P9", title: "Eski ürün" }],
    };
    const user = await show();
    await user.click(screen.getByRole("button", { name: /^İçe aktar/ }));
    expect(await screen.findByText("Güncellendi")).toBeTruthy();
    expect(screen.getByText("Maliyet fiyatı, Stok (P1-K-M)")).toBeTruthy();
    expect(screen.getByText(/Dosyada olmayan ürünler/)).toBeTruthy();
  });

  it("explains a run that the safety brake stopped", async () => {
    runState = {
      status: "stopped",
      results: [],
      stopped_reasons: ["Daha önce alınan 10 üründen 5 tanesi dosyada yok (%30 sınırı aşıldı)."],
    };
    const user = await show();
    await user.click(screen.getByRole("button", { name: /^İçe aktar/ }));
    expect(await screen.findByText(/İçe aktarma durduruldu/)).toBeTruthy();
    expect(screen.getByText(/%30 sınırı aşıldı/)).toBeTruthy();
    expect(screen.getByText(/Hiçbir şey değiştirilmedi/)).toBeTruthy();
  });
});

const FEED = "https://sup.example/export.xml?token=s3cr3t";

async function fetchNow() {
  sourceState = { url: FEED };
  const user = mount();
  await user.click(await screen.findByRole("button", { name: "Adresten getir" }));
  await screen.findByText("Yazlık Elbise");
  return user;
}

describe("new items waiting after a scheduled fetch", () => {
  it("says how many wait for review", async () => {
    sourceState = { waiting_new: 4 };
    mount();
    expect(await screen.findByText(/4 yeni ürün inceleme bekliyor/)).toBeTruthy();
  });

  it("says nothing when none wait", async () => {
    sourceState = { waiting_new: 0 };
    mount();
    await screen.findByLabelText("XML dosyası");
    expect(screen.queryByText(/inceleme bekliyor/)).toBeNull();
  });
});

describe("fetching from the address", () => {
  it("offers no fetch for a source without an address", async () => {
    const user = mount();
    await screen.findByLabelText("XML dosyası");
    expect(screen.queryByRole("button", { name: "Adresten getir" })).toBeNull();
    expect(user).toBeTruthy();
  });

  it("previews the fetched file without sending one, and never shows the token", async () => {
    await fetchNow();
    expect(posted("/fetch/preview")).toHaveLength(1);
    expect(posted("/preview")).toHaveLength(1);
    expect(within(row("Yazlık Elbise")).getByText("Yeni")).toBeTruthy();
    expect(screen.getByText(/sup\.example/)).toBeTruthy();
    expect(document.body.textContent).not.toContain("s3cr3t");
  });

  it("runs the ticked items through the fetch run, not an upload", async () => {
    const user = await fetchNow();
    await user.click(within(row("Yazlık Elbise")).getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /İçe aktar \(1\)/ }));
    await waitFor(() => expect(posted("/fetch/runs")).toHaveLength(1));
    const form = sentForm("/fetch/runs");
    expect(form.getAll("codes")).toEqual(["P1"]);
    expect(form.get("file")).toBeNull();
    expect(posted("/runs").filter((c) => !c[0].includes("/fetch/"))).toHaveLength(0);
  });

  it("shows why a fetch failed and lists nothing", async () => {
    sourceState = { url: FEED };
    const user = mount();
    api.POST.mockRejectedValue(new Error("Dosya adresten alınamadı: Bağlantı kurulamadı."));
    await user.click(await screen.findByRole("button", { name: "Adresten getir" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Bağlantı kurulamadı");
    expect(screen.queryByRole("table")).toBeNull();
    expect(document.body.textContent).not.toContain("s3cr3t");
  });

  it("fetches again after the matches are saved", async () => {
    const user = await fetchNow();
    await user.selectOptions(screen.getByLabelText(/Kategori: Erkek > Gömlek/), "2");
    await user.click(screen.getByRole("button", { name: "Eşleşmeleri kaydet" }));
    await waitFor(() => expect(posted("/fetch/preview")).toHaveLength(2));
  });

  it("goes back to uploads when a file is chosen after a fetch", async () => {
    const user = await fetchNow();
    await user.upload(
      screen.getByLabelText("XML dosyası"),
      new File(["<a/>"], "tedarik.xml", { type: "text/xml" }),
    );
    await waitFor(() => expect(posted("/fetch/preview")).toHaveLength(1));
    await waitFor(() => expect(posted("/preview").length).toBeGreaterThan(1));
    await user.click(within(row("Yazlık Elbise")).getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /İçe aktar \(1\)/ }));
    await waitFor(() =>
      expect(posted("/runs").filter((c) => !c[0].includes("/fetch/"))).toHaveLength(1),
    );
  });
});
