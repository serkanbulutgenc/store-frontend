// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { SourceEditor } from "./source-editor";

const api = vi.hoisted(() => ({ GET: vi.fn(), POST: vi.fn(), PATCH: vi.fn() }));
vi.mock("@/lib/api/clients", () => ({ adminApi: api }));

const STORE_FIELDS = [
  ["product_code", "Ürün kodu", "product", ["nested"]],
  ["title", "Ürün adı", "product", ["nested", "flat"]],
  ["category", "Kategori", "product", ["nested", "flat"]],
  ["price", "Fiyat", "product", ["nested", "flat"]],
  ["brand", "Marka", "product", []],
  ["variant_code", "Varyant kodu", "variant", ["nested", "flat"]],
  ["barcode", "Barkod", "variant", []],
].map(([key, label, level, required_for]) => ({
  key,
  label,
  level,
  required_for,
  multiple: false,
}));

const PRODUCT = "/catalog/products/product";
const VARIANT = `${PRODUCT}/variants/variant`;
const field = (path: string, samples: string[]) => ({ path, samples, repeated: false });

const ELEMENTS_ONLY = {
  elements: [
    { path: PRODUCT, count: 2 },
    { path: VARIANT, count: 3 },
  ],
  item_count: null,
  fields: [],
  variant_count: null,
  variant_fields: [],
};
const PRODUCT_FIELDS = {
  ...ELEMENTS_ONLY,
  item_count: 2,
  fields: [
    field("@id", ["P1", "P2"]),
    field("title", ["Yazlık Elbise", "Keten Gömlek"]),
    field("category", ["Kadın > Elbise"]),
    field("price", ["199.90", "149.50"]),
  ],
};
const WITH_VARIANTS = {
  ...PRODUCT_FIELDS,
  variant_count: 3,
  variant_fields: [
    field("@sku", ["P1-K-M", "P1-K-L"]),
    field("colour", ["Kırmızı", "Mavi"]),
    field("size", ["M", "L"]),
    field("barcode", ["4006381333931"]),
  ],
};

const SAVED = {
  id: 7,
  name: "Tedarikçi A",
  shape: "nested",
  item_path: PRODUCT,
  variant_path: VARIANT,
  group_field: "",
  mapping: {
    product_code: "@id",
    title: "title",
    category: "category",
    price: "price",
    variant_code: "@sku",
    "option:1": "colour",
    "option:2": "size",
  },
  stock_mode: "theirs",
  price_markup: null,
  price_round: 1,
  default_product_class: null,
  category_matches: {},
  option_matches: {},
  overwrite: ["cost_price", "stock"],
  updated_at: "2026-12-06T10:00:00Z",
};

const OVERWRITABLE = [
  { key: "cost_price", label: "Maliyet fiyatı", default: true },
  { key: "price", label: "Satış fiyatı (kaynağın fiyat kuralıyla)", default: false },
  { key: "stock", label: "Stok", default: true },
  { key: "title", label: "Ürün adı", default: false },
];

const OPTIONS = [
  { id: 1, name: "Renk", meaning: "colour", class_count: 1, values: [] },
  { id: 2, name: "Beden", meaning: "size", class_count: 1, values: [] },
];

const CLASSES = [
  { id: 4, name: "Giyim", sizes: ["S", "M"] },
  { id: 5, name: "Ayakkabı", sizes: ["40"] },
];

/** What the screen sent to the inspect endpoint, read out of its multipart body. */
function inspected(call: number) {
  const init = api.POST.mock.calls.filter((c) => c[0].endsWith("/inspect"))[call]?.[1];
  const form = init.bodySerializer() as FormData;
  return {
    file: (form.get("file") as File | null)?.name,
    item_path: form.get("item_path"),
    variant_path: form.get("variant_path"),
  };
}

function inspectAnswers(...answers: unknown[]) {
  const queue = [...answers];
  api.POST.mockImplementation(async (url: string) => {
    if (url.endsWith("/inspect")) {
      const next = queue.length > 1 ? queue.shift() : queue[0];
      if (next instanceof Error) throw next;
      return { data: next };
    }
    return { data: { ...SAVED, id: 9 } };
  });
}

async function show(sourceId?: number) {
  api.GET.mockImplementation(async (url: string) => ({
    data: url.endsWith("/fields")
      ? STORE_FIELDS
      : url.endsWith("/product-classes")
        ? CLASSES
        : url.endsWith("/options")
          ? OPTIONS
          : url.endsWith("/overwritable")
            ? OVERWRITABLE
            : SAVED,
  }));
  api.PATCH.mockResolvedValue({ data: SAVED });
  const onSaved = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Suspense>
        <SourceEditor sourceId={sourceId} onSaved={onSaved} />
      </Suspense>
    </QueryClientProvider>,
  );
  await screen.findByLabelText("Kaynak adı");
  return { user: userEvent.setup(), onSaved };
}

const select = (label: string | RegExp) => screen.getByLabelText(label) as HTMLSelectElement;
const optionTexts = (el: HTMLSelectElement) => [...el.options].map((o) => o.textContent);
const xml = () => new File(["<a/>"], "tedarik.xml", { type: "text/xml" });

beforeEach(() => inspectAnswers(ELEMENTS_ONLY));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

type User = ReturnType<typeof userEvent.setup>;

/** Maps the required fields from a sample file and presses Kaydet. */
async function fillAndSave(user: User, saveError?: Error) {
  inspectAnswers(ELEMENTS_ONLY, PRODUCT_FIELDS, WITH_VARIANTS);
  if (saveError) {
    const answer = api.POST.getMockImplementation();
    api.POST.mockImplementation(async (url: string, init: unknown) => {
      if (url === "/api/admin/import-sources") throw saveError;
      return answer?.(url, init);
    });
  }
  await user.upload(screen.getByLabelText("Örnek XML dosyası"), xml());
  await user.selectOptions(await screen.findByLabelText("Ürün öğesi"), PRODUCT);
  await user.selectOptions(await screen.findByLabelText("Varyant öğesi"), VARIANT);
  await waitFor(() => expect(optionTexts(select(/^Renk/))).toContain("colour — Kırmızı · Mavi"));
  for (const [label, value] of [
    [/^Ürün kodu/, "@id"],
    [/^Ürün adı \*/, "title"],
    [/^Kategori/, "category"],
    [/^Fiyat/, "price"],
    [/^Varyant kodu/, "@sku"],
    [/^Renk/, "colour"],
    [/^Beden/, "size"],
  ] as const) {
    await user.selectOptions(select(label), value);
  }
  await user.click(screen.getByRole("button", { name: "Kaydet" }));
}

/** The body the editor posted when saved. */
async function submitBody(user: User) {
  await fillAndSave(user);
  await waitFor(() =>
    expect(api.POST.mock.calls.some((c) => c[0] === "/api/admin/import-sources")).toBe(true),
  );
  return api.POST.mock.calls.find((c) => c[0] === "/api/admin/import-sources")?.[1].body;
}

describe("the Options", () => {
  it("each get their own field, saved under the Option's id", async () => {
    const { user } = await show();
    await user.type(screen.getByLabelText("Kaynak adı"), "Tedarikçi A");
    const body = await submitBody(user);
    expect(body.mapping["option:1"]).toBe("colour");
    expect(body.mapping["option:2"]).toBe("size");
    expect(body.mapping.colour).toBeUndefined();
  });
});

describe("the address", () => {
  const TOKEN_URL = "https://sup.example/export.xml?token=s3cr3t";

  it("is masked until the Owner chooses to show it", async () => {
    const { user } = await show();
    const input = screen.getByLabelText("Adres") as HTMLInputElement;
    expect(input.type).toBe("password");
    await user.click(screen.getByRole("button", { name: "Göster" }));
    expect(input.type).toBe("text");
    await user.click(screen.getByRole("button", { name: "Gizle" }));
    expect(input.type).toBe("password");
  });

  it("has no username or password fields", async () => {
    await show();
    expect(screen.queryByLabelText(/kullanıcı adı|parola|şifre/i)).toBeNull();
  });

  it("is saved with the source", async () => {
    const { user } = await show();
    await user.type(screen.getByLabelText("Adres"), TOKEN_URL);
    await user.type(screen.getByLabelText("Kaynak adı"), "Tedarikçi A");
    const body = await submitBody(user);
    expect(body.url).toBe(TOKEN_URL);
  });

  const slider = () => screen.getByLabelText("Otomatik getirme aralığı") as HTMLInputElement;
  // jsdom does not move a range input with the keyboard, so set its position directly.
  const slideTo = (position: number) =>
    fireEvent.change(slider(), { target: { value: String(position) } });

  it("offers a period only once there is an address, off by default", async () => {
    const { user } = await show();
    expect(slider().type).toBe("range");
    expect(slider().disabled).toBe(true);
    expect(slider().getAttribute("aria-valuetext")).toBe("Kapalı");
    await user.type(screen.getByLabelText("Adres"), TOKEN_URL);
    expect(slider().disabled).toBe(false);
  });

  it("runs from off through five minutes to two days", async () => {
    const { user } = await show();
    await user.type(screen.getByLabelText("Adres"), TOKEN_URL);
    expect([slider().min, slider().max, slider().step]).toEqual(["0", "16", "1"]);
    slideTo(1);
    expect(slider().getAttribute("aria-valuetext")).toBe("5 dakikada bir");
    expect(screen.getByText("5 dakikada bir")).toBeTruthy();
    slideTo(16);
    expect(slider().getAttribute("aria-valuetext")).toBe("48 saatte bir");
  });

  it("saves the chosen period in minutes", async () => {
    const { user } = await show();
    await user.type(screen.getByLabelText("Adres"), TOKEN_URL);
    slideTo(3);
    await user.type(screen.getByLabelText("Kaynak adı"), "Tedarikçi A");
    const body = await submitBody(user);
    expect(body.fetch_every_minutes).toBe(15);
  });

  it("is saved off when the address was cleared after choosing a period", async () => {
    const { user } = await show();
    await user.type(screen.getByLabelText("Adres"), TOKEN_URL);
    slideTo(3);
    await user.clear(screen.getByLabelText("Adres"));
    expect(slider().getAttribute("aria-valuetext")).toBe("Kapalı");
    await user.type(screen.getByLabelText("Kaynak adı"), "Tedarikçi A");
    const body = await submitBody(user);
    expect(body.fetch_every_minutes).toBeNull();
  });

  it("comes back masked when a saved source is edited", async () => {
    api.GET.mockImplementation(async (url: string) => ({
      data: url.endsWith("/fields")
        ? STORE_FIELDS
        : url.endsWith("/product-classes")
          ? CLASSES
          : url.endsWith("/options")
            ? OPTIONS
            : url.endsWith("/overwritable")
              ? OVERWRITABLE
              : { ...SAVED, url: TOKEN_URL },
    }));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Suspense>
          <SourceEditor sourceId={7} onSaved={vi.fn()} />
        </Suspense>
      </QueryClientProvider>,
    );
    const input = (await screen.findByLabelText("Adres")) as HTMLInputElement;
    expect(input.type).toBe("password");
    expect(input.value).toBe(TOKEN_URL);
    expect(screen.queryByText(TOKEN_URL)).toBeNull();
  });

  it("shows a refusal from the API without repeating the address", async () => {
    const { user } = await show();
    await user.type(screen.getByLabelText("Adres"), "ftp://x/y");
    await user.type(screen.getByLabelText("Kaynak adı"), "Tedarikçi A");
    await fillAndSave(
      user,
      new ApiError(422, "unprocessable", "Adres geçerli bir http(s) bağlantısı değil."),
    );
    expect(await screen.findByText(/geçerli bir http\(s\) bağlantısı değil/)).toBeTruthy();
  });
});

describe("a new source", () => {
  it("marks the required fields and says what is still missing", async () => {
    await show();
    expect(screen.getByText("Ürün kodu *")).toBeTruthy();
    expect(screen.getByText("Marka")).toBeTruthy();
    expect(screen.getByText(/Eksik:.*Kaynak adı.*Ürün öğesi.*Varyant öğesi/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Kaydet" }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it("reads the uploaded file and offers its elements to pick from", async () => {
    const { user } = await show();
    await user.upload(screen.getByLabelText("Örnek XML dosyası"), xml());
    await waitFor(() => expect(optionTexts(select("Ürün öğesi"))).toContain(`${PRODUCT} (2)`));
    expect(inspected(0)).toEqual({ file: "tedarik.xml", item_path: null, variant_path: null });
    expect(optionTexts(select("Ürün öğesi"))).toContain(`${VARIANT} (3)`);
  });

  it("shows the product's fields with real sample values once its element is chosen", async () => {
    inspectAnswers(ELEMENTS_ONLY, PRODUCT_FIELDS);
    const { user } = await show();
    await user.upload(screen.getByLabelText("Örnek XML dosyası"), xml());
    await user.selectOptions(await screen.findByLabelText("Ürün öğesi"), PRODUCT);
    await waitFor(() => expect(inspected(1).item_path).toBe(PRODUCT));
    const title = select(/^Ürün adı \*/);
    await waitFor(() =>
      expect(optionTexts(title)).toContain("title — Yazlık Elbise · Keten Gömlek"),
    );
    expect(optionTexts(select(/^Ürün kodu/))).toContain("@id — P1 · P2");
  });

  it("offers variant elements inside the product element and their fields for variant fields", async () => {
    inspectAnswers(ELEMENTS_ONLY, PRODUCT_FIELDS, WITH_VARIANTS);
    const { user } = await show();
    await user.upload(screen.getByLabelText("Örnek XML dosyası"), xml());
    await user.selectOptions(await screen.findByLabelText("Ürün öğesi"), PRODUCT);
    const variant = await screen.findByLabelText("Varyant öğesi");
    await waitFor(() =>
      expect(optionTexts(variant as HTMLSelectElement)).toContain(`${VARIANT} (3)`),
    );
    expect(optionTexts(variant as HTMLSelectElement)).not.toContain(`${PRODUCT} (2)`);
    await user.selectOptions(variant, VARIANT);
    await waitFor(() => expect(inspected(2).variant_path).toBe(VARIANT));
    await waitFor(() => expect(optionTexts(select(/^Renk/))).toContain("colour — Kırmızı · Mavi"));
    expect(optionTexts(select(/^Renk/))).not.toContain("title — Yazlık Elbise · Keten Gömlek");
  });

  it("saves the mapping once everything required is chosen", async () => {
    inspectAnswers(ELEMENTS_ONLY, PRODUCT_FIELDS, WITH_VARIANTS);
    const { user, onSaved } = await show();
    await user.type(screen.getByLabelText("Kaynak adı"), "Tedarikçi A");
    await user.upload(screen.getByLabelText("Örnek XML dosyası"), xml());
    await user.selectOptions(await screen.findByLabelText("Ürün öğesi"), PRODUCT);
    const variant = await screen.findByLabelText("Varyant öğesi");
    await user.selectOptions(variant, VARIANT);
    await waitFor(() => expect(optionTexts(select(/^Renk/))).toContain("colour — Kırmızı · Mavi"));
    for (const [label, value] of [
      [/^Ürün kodu/, "@id"],
      [/^Ürün adı \*/, "title"],
      [/^Kategori/, "category"],
      [/^Fiyat/, "price"],
      [/^Varyant kodu/, "@sku"],
      [/^Renk/, "colour"],
      [/^Beden/, "size"],
    ] as const) {
      await user.selectOptions(select(label), value);
    }
    const save = screen.getByRole("button", { name: "Kaydet" }) as HTMLButtonElement;
    expect(save.disabled).toBe(false);
    await user.click(save);
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const [url, init] = api.POST.mock.calls.find((c) => c[0] === "/api/admin/import-sources") ?? [];
    expect(url).toBe("/api/admin/import-sources");
    expect(init.body).toEqual({
      name: "Tedarikçi A",
      shape: "nested",
      item_path: PRODUCT,
      variant_path: VARIANT,
      group_field: "",
      mapping: SAVED.mapping,
      stock_mode: "theirs",
      price_markup: null,
      price_round: 1,
      default_product_class: null,
      overwrite: ["cost_price", "stock"],
      url: "",
      fetch_every_minutes: null,
    });
  });

  it("saves the stock, price and class rules with the source", async () => {
    inspectAnswers(ELEMENTS_ONLY, PRODUCT_FIELDS, WITH_VARIANTS);
    const { user, onSaved } = await show();
    await user.type(screen.getByLabelText("Kaynak adı"), "Tedarikçi A");
    await user.upload(screen.getByLabelText("Örnek XML dosyası"), xml());
    await user.selectOptions(await screen.findByLabelText("Ürün öğesi"), PRODUCT);
    await user.selectOptions(await screen.findByLabelText("Varyant öğesi"), VARIANT);
    await waitFor(() => expect(optionTexts(select(/^Renk/))).toContain("colour — Kırmızı · Mavi"));
    for (const [label, value] of [
      [/^Ürün kodu/, "@id"],
      [/^Ürün adı \*/, "title"],
      [/^Kategori/, "category"],
      [/^Fiyat/, "price"],
      [/^Varyant kodu/, "@sku"],
      [/^Renk/, "colour"],
      [/^Beden/, "size"],
    ] as const) {
      await user.selectOptions(select(label), value);
    }
    await user.selectOptions(select("Stok kaynağı"), "mine");
    await user.type(screen.getByLabelText("Satış fiyatı çarpanı"), "1,35");
    await user.selectOptions(select("Yuvarlama"), "5");
    await user.selectOptions(select("Varsayılan ürün sınıfı"), "4");
    await user.click(screen.getByRole("button", { name: "Kaydet" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const [, init] = api.POST.mock.calls.find((c) => c[0] === "/api/admin/import-sources") ?? [];
    expect(init.body).toMatchObject({
      stock_mode: "mine",
      price_markup: "1.35",
      price_round: 5,
      default_product_class: 4,
    });
  });

  it("a flat file asks for the grouping field instead of a variant element or product code", async () => {
    const { user } = await show();
    await user.selectOptions(select("Biçim"), "flat");
    expect(screen.queryByLabelText("Varyant öğesi")).toBeNull();
    expect(screen.getByLabelText(/^Ürünleri bağlayan alan/)).toBeTruthy();
    expect(screen.queryByText("Ürün kodu *")).toBeNull();
    expect(screen.getByText(/Eksik:.*Ürünleri bağlayan alan/)).toBeTruthy();
  });

  it("shows the API's reason for an unreadable or unsafe file and keeps the form", async () => {
    inspectAnswers(new ApiError(422, "validation_error", "XML okunamadı: satır 1", {}));
    const { user } = await show();
    await user.type(screen.getByLabelText("Kaynak adı"), "Tedarikçi A");
    await user.upload(screen.getByLabelText("Örnek XML dosyası"), xml());
    expect(await screen.findByText("XML okunamadı: satır 1")).toBeTruthy();
    expect((screen.getByLabelText("Kaynak adı") as HTMLInputElement).value).toBe("Tedarikçi A");
  });
});

describe("a saved source", () => {
  it("opens with its mapping chosen, before any file is uploaded", async () => {
    await show(7);
    expect((screen.getByLabelText("Kaynak adı") as HTMLInputElement).value).toBe("Tedarikçi A");
    expect(select("Ürün öğesi").value).toBe(PRODUCT);
    expect(select(/^Ürün adı \*/).value).toBe("title");
    expect(select(/^Renk/).value).toBe("colour");
    expect(screen.queryByText(/Eksik:/)).toBeNull();
  });

  it("reads a new file with the saved elements and shows samples beside the saved mapping", async () => {
    inspectAnswers(WITH_VARIANTS);
    const { user } = await show(7);
    await user.upload(screen.getByLabelText("Örnek XML dosyası"), xml());
    await waitFor(() =>
      expect(inspected(0)).toMatchObject({ item_path: PRODUCT, variant_path: VARIANT }),
    );
    await waitFor(() =>
      expect(
        within(select(/^Ürün adı \*/)).getByText("title — Yazlık Elbise · Keten Gömlek"),
      ).toBeTruthy(),
    );
    expect(select(/^Ürün adı \*/).value).toBe("title");
  });

  it("saves changes to the same source", async () => {
    const { user, onSaved } = await show(7);
    await user.clear(screen.getByLabelText("Kaynak adı"));
    await user.type(screen.getByLabelText("Kaynak adı"), "Yeni ad");
    await user.click(screen.getByRole("button", { name: "Kaydet" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(api.PATCH.mock.calls[0]?.[0]).toBe("/api/admin/import-sources/{source_id}");
    expect(api.PATCH.mock.calls[0]?.[1].params.path.source_id).toBe(7);
    expect(api.PATCH.mock.calls[0]?.[1].body).toMatchObject({ name: "Yeni ad" });
  });

  it("shows what the API refused on save", async () => {
    const { user, onSaved } = await show(7);
    api.PATCH.mockRejectedValue(
      new ApiError(409, "name_taken", "Bu ada sahip bir kaynak zaten var.", {}),
    );
    await user.click(screen.getByRole("button", { name: "Kaydet" }));
    expect(await screen.findByText("Bu ada sahip bir kaynak zaten var.")).toBeTruthy();
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe("what a re-import may overwrite", () => {
  const box = (label: string) => screen.getByLabelText(label) as HTMLInputElement;

  it("offers every overwritable field and ticks the defaults for a new source", async () => {
    await show();
    expect(box("Maliyet fiyatı").checked).toBe(true);
    expect(box("Stok").checked).toBe(true);
    expect(box("Satış fiyatı (kaynağın fiyat kuralıyla)").checked).toBe(false);
    expect(box("Ürün adı").checked).toBe(false);
  });

  it("shows a saved source's own choice, not the defaults", async () => {
    api.GET.mockImplementation(async (url: string) => ({
      data: url.endsWith("/fields")
        ? STORE_FIELDS
        : url.endsWith("/product-classes")
          ? CLASSES
          : url.endsWith("/options")
            ? OPTIONS
            : url.endsWith("/overwritable")
              ? OVERWRITABLE
              : { ...SAVED, overwrite: ["title"] },
    }));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Suspense>
          <SourceEditor sourceId={7} onSaved={vi.fn()} />
        </Suspense>
      </QueryClientProvider>,
    );
    await screen.findByLabelText("Kaynak adı");
    expect(box("Ürün adı").checked).toBe(true);
    expect(box("Maliyet fiyatı").checked).toBe(false);
  });

  it("sends the chosen fields, in the list's order", async () => {
    inspectAnswers(ELEMENTS_ONLY, PRODUCT_FIELDS, WITH_VARIANTS);
    const { user, onSaved } = await show();
    await user.type(screen.getByLabelText("Kaynak adı"), "Tedarikçi A");
    await user.upload(screen.getByLabelText("Örnek XML dosyası"), xml());
    await user.selectOptions(await screen.findByLabelText("Ürün öğesi"), PRODUCT);
    await user.selectOptions(await screen.findByLabelText("Varyant öğesi"), VARIANT);
    await waitFor(() => expect(optionTexts(select(/^Renk/))).toContain("colour — Kırmızı · Mavi"));
    for (const [label, value] of [
      [/^Ürün kodu/, "@id"],
      [/^Ürün adı \*/, "title"],
      [/^Kategori/, "category"],
      [/^Fiyat/, "price"],
      [/^Varyant kodu/, "@sku"],
      [/^Renk/, "colour"],
      [/^Beden/, "size"],
    ] as const) {
      await user.selectOptions(select(label), value);
    }
    await user.click(box("Satış fiyatı (kaynağın fiyat kuralıyla)"));
    await user.click(box("Stok"));
    await user.click(screen.getByRole("button", { name: "Kaydet" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const [, init] = api.POST.mock.calls.find((c) => c[0] === "/api/admin/import-sources") ?? [];
    expect(init.body.overwrite).toEqual(["cost_price", "price"]);
  });
});
