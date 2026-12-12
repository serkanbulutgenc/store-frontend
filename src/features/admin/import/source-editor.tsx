import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ApiError } from "@/lib/api/errors";
import { optionsQuery, productClassesQuery } from "../catalog/queries";
import {
  overwritableQuery,
  sourceQuery,
  storeFieldsQuery,
  useInspectXml,
  useSaveSource,
} from "./queries";
import {
  choicesFor,
  emptyForm,
  type ImportSource,
  itemCandidates,
  missingRequired,
  optionKey,
  PERIOD_STEPS,
  ROUNDINGS,
  type Shape,
  type SourceForm,
  type StockMode,
  type StoreField,
  sampleText,
  scheduleLabel,
  toBody,
  toForm,
  variantCandidates,
  type XmlElement,
  type XmlInspection,
} from "./source-form";

const message = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

/** An element select: the file's elements, and the saved path when the file is not loaded. */
function ElementSelect({
  label,
  value,
  elements,
  onChange,
}: {
  label: string;
  value: string;
  elements: XmlElement[];
  onChange: (path: string) => void;
}) {
  const known = elements.some((e) => e.path === value);
  return (
    <div className="space-y-1">
      <label htmlFor={label} className="block font-medium">
        {label}
      </label>
      <Select id={label} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Seçin</option>
        {value && !known && <option value={value}>{value}</option>}
        {elements.map((e) => (
          <option key={e.path} value={e.path}>
            {`${e.path} (${e.count})`}
          </option>
        ))}
      </Select>
    </div>
  );
}

function FieldSelect({
  id,
  label,
  required,
  value,
  choices,
  onChange,
}: {
  id: string;
  label: string;
  required: boolean;
  value: string;
  choices: ReturnType<typeof choicesFor>;
  onChange: (path: string) => void;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block font-medium">
        {required ? `${label} *` : label}
      </label>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">—</option>
        {choices.map((c) => (
          <option key={c.path} value={c.path}>
            {c.samples.length ? `${c.path} — ${sampleText(c.samples)}` : c.path}
          </option>
        ))}
      </Select>
    </div>
  );
}

function EditorForm({
  initial,
  sourceId,
  onSaved,
}: {
  initial: SourceForm;
  sourceId?: number;
  onSaved: (source: ImportSource) => void;
}) {
  const { data: fields } = useSuspenseQuery(storeFieldsQuery);
  const { data: classes } = useSuspenseQuery(productClassesQuery);
  const { data: options } = useSuspenseQuery(optionsQuery);
  const { data: overwritable } = useSuspenseQuery(overwritableQuery);
  // A new source starts with the server's defaults; a saved one keeps its own choice.
  const [form, setForm] = useState(() =>
    sourceId === undefined
      ? { ...initial, overwrite: overwritable.filter((o) => o.default).map((o) => o.key) }
      : initial,
  );
  const [file, setFile] = useState<File | null>(null);
  const [inspection, setInspection] = useState<XmlInspection | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const inspect = useInspectXml();
  const save = useSaveSource(sourceId);

  const nested = form.shape === "nested";
  const elements = inspection?.elements ?? [];
  const missing = missingRequired(form, fields);

  async function look(next: File, item: string, variant: string) {
    setProblem(null);
    try {
      setInspection(
        await inspect.mutateAsync({ file: next, item_path: item, variant_path: variant }),
      );
    } catch (err) {
      if (item) {
        // The saved elements may not exist in this file: show its elements to choose again.
        try {
          setInspection(await inspect.mutateAsync({ file: next }));
        } catch {
          setInspection(null);
        }
      } else {
        setInspection(null);
      }
      setProblem(message(err, "Dosya okunamadı."));
    }
  }

  const update = (changes: Partial<SourceForm>) => setForm((f) => ({ ...f, ...changes }));

  function pickFile(chosen: File | undefined) {
    if (!chosen) return;
    setFile(chosen);
    void look(chosen, form.item_path, nested ? form.variant_path : "");
  }

  function pickItem(path: string) {
    update({ item_path: path, variant_path: "", group_field: "" });
    if (file && path) void look(file, path, "");
  }

  function pickVariant(path: string) {
    update({ variant_path: path });
    if (file && path) void look(file, form.item_path, path);
  }

  function pickShape(shape: Shape) {
    update({ shape, variant_path: "", group_field: "" });
    if (file && form.item_path) void look(file, form.item_path, "");
  }

  async function submit() {
    if (missing.length > 0 || save.isPending) return;
    try {
      onSaved(await save.mutateAsync(toBody(form)));
    } catch (err) {
      setProblem(message(err, "Kaydedilemedi."));
    }
  }

  const rows = (level: string) => [
    ...fields
      .filter((f: StoreField) => f.level === level)
      .map((f: StoreField) => (
        <FieldSelect
          key={f.key}
          id={`map-${f.key}`}
          label={f.label}
          required={f.required_for.includes(form.shape)}
          value={form.mapping[f.key] ?? ""}
          choices={choicesFor(level, form.shape, inspection, form.mapping[f.key] ?? "")}
          onChange={(path) => update({ mapping: { ...form.mapping, [f.key]: path } })}
        />
      )),
    // Each Option of the store is read from its own file field (a variant's value of it).
    ...(level === "variant"
      ? options.map((o) => {
          const key = optionKey(o.id);
          return (
            <FieldSelect
              key={key}
              id={`map-${key}`}
              label={o.name}
              required={false}
              value={form.mapping[key] ?? ""}
              choices={choicesFor(level, form.shape, inspection, form.mapping[key] ?? "")}
              onChange={(path) => update({ mapping: { ...form.mapping, [key]: path } })}
            />
          );
        })
      : []),
  ];

  return (
    <div className="max-w-3xl space-y-6">
      <div className="space-y-1">
        <label htmlFor="source-name" className="block font-medium">
          Kaynak adı
        </label>
        <Input
          id="source-name"
          value={form.name}
          onChange={(e) => update({ name: e.target.value })}
        />
      </div>

      <AddressField value={form.url} onChange={(url) => update({ url })} />

      <ScheduleField
        value={form.url.trim() ? form.fetch_every_minutes : null}
        disabled={!form.url.trim()}
        onChange={(fetch_every_minutes) => update({ fetch_every_minutes })}
      />

      <div className="space-y-1">
        <label htmlFor="source-shape" className="block font-medium">
          Biçim
        </label>
        <Select
          id="source-shape"
          value={form.shape}
          onChange={(e) => pickShape(e.target.value as Shape)}
        >
          <option value="nested">İç içe (ürünün içinde varyantlar)</option>
          <option value="flat">Düz (her satır bir varyant)</option>
        </Select>
      </div>

      <div className="space-y-1">
        <label htmlFor="source-file" className="block font-medium">
          Örnek XML dosyası
        </label>
        <input
          id="source-file"
          type="file"
          accept=".xml,text/xml,application/xml"
          className="block"
          onChange={(e) => pickFile(e.target.files?.[0])}
        />
        <span className="block text-muted-foreground">
          Dosya kaydedilmez; öğeleri ve örnek değerleri görmek için seçilir.
        </span>
      </div>

      {problem && (
        <p role="alert" className="whitespace-pre-line text-red-700">
          {problem}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <ElementSelect
          label="Ürün öğesi"
          value={form.item_path}
          elements={itemCandidates(elements)}
          onChange={pickItem}
        />
        {nested && (
          <ElementSelect
            label="Varyant öğesi"
            value={form.variant_path}
            elements={variantCandidates(elements, form.item_path)}
            onChange={pickVariant}
          />
        )}
        {!nested && (
          <FieldSelect
            id="source-group"
            label="Ürünleri bağlayan alan"
            required
            value={form.group_field}
            choices={choicesFor("product", form.shape, inspection, form.group_field)}
            onChange={(path) => update({ group_field: path })}
          />
        )}
      </div>

      <section className="space-y-3">
        <h2 className="font-semibold">Ürün alanları</h2>
        <div className="grid gap-4 sm:grid-cols-2">{rows("product")}</div>
      </section>
      <section className="space-y-3">
        <h2 className="font-semibold">Varyant alanları</h2>
        <div className="grid gap-4 sm:grid-cols-2">{rows("variant")}</div>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">Kurallar</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="rule-stock" className="block font-medium">
              Stok kaynağı
            </label>
            <Select
              id="rule-stock"
              value={form.stock_mode}
              onChange={(e) => update({ stock_mode: e.target.value as StockMode })}
            >
              <option value="theirs">Onların stoğu (yalnızca bilgi olarak gösterilir)</option>
              <option value="mine">Benim stoğum (mağaza stoğunu dosya belirler)</option>
            </Select>
          </div>
          <div className="space-y-1">
            <label htmlFor="rule-class" className="block font-medium">
              Varsayılan ürün sınıfı
            </label>
            <Select
              id="rule-class"
              value={form.default_product_class ?? ""}
              onChange={(e) =>
                update({ default_product_class: e.target.value ? Number(e.target.value) : null })
              }
            >
              <option value="">Seçilmedi</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <label htmlFor="rule-markup" className="block font-medium">
              Satış fiyatı çarpanı
            </label>
            <Input
              id="rule-markup"
              inputMode="decimal"
              placeholder="Boş: dosyadaki fiyat"
              value={form.price_markup}
              onChange={(e) => update({ price_markup: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="rule-round" className="block font-medium">
              Yuvarlama
            </label>
            <Select
              id="rule-round"
              value={form.price_round}
              onChange={(e) => update({ price_round: Number(e.target.value) })}
            >
              {ROUNDINGS.map((r) => (
                <option key={r} value={r}>
                  {`En yakın ${r} TL`}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <span className="block text-muted-foreground">
          Çarpan girilirse satış fiyatı dosyadaki fiyat × çarpandır ve yuvarlanır; boşsa dosyadaki
          fiyat aynen kullanılır.
        </span>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Yeniden içe aktarmada üzerine yazılacak alanlar</h2>
        <p className="text-muted-foreground">
          Daha önce alınmış ürünler için yeni bir dosya yüklenince yalnızca işaretli alanlar
          güncellenir. Kategori, fotoğraf, barkod, renk ve beden hiç değişmez.
        </p>
        <div className="grid gap-1 sm:grid-cols-2">
          {overwritable.map((o) => (
            <label key={o.key} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={form.overwrite.includes(o.key)}
                onChange={(e) =>
                  update({
                    overwrite: overwritable
                      .filter((x) =>
                        x.key === o.key ? e.target.checked : form.overwrite.includes(x.key),
                      )
                      .map((x) => x.key),
                  })
                }
              />
              {o.label}
            </label>
          ))}
        </div>
      </section>

      {missing.length > 0 && <p className="text-muted-foreground">Eksik: {missing.join(", ")}</p>}
      <Button type="button" disabled={missing.length > 0 || save.isPending} onClick={submit}>
        Kaydet
      </Button>
    </div>
  );
}

function Saved({ id, onSaved }: { id: number; onSaved: (s: ImportSource) => void }) {
  const { data } = useSuspenseQuery(sourceQuery(id));
  return <EditorForm initial={toForm(data)} sourceId={id} onSaved={onSaved} />;
}

/** Creates or edits an Import source; the file is only read to show elements and samples. */
/** The address to fetch from. It may carry a token, so it is masked until shown. */
function AddressField({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="space-y-1">
      <label htmlFor="source-url" className="block font-medium">
        Adres
      </label>
      <div className="flex gap-2">
        <Input
          id="source-url"
          type={shown ? "text" : "password"}
          autoComplete="off"
          data-1p-ignore
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <Button type="button" variant="outline" onClick={() => setShown(!shown)}>
          {shown ? "Gizle" : "Göster"}
        </Button>
      </div>
      <p className="text-muted-foreground">
        İsteğe bağlı. Dosyanın okunacağı bağlantı; gerekirse kendi anahtarını taşır, kullanıcı adı
        ve parola yoktur. Yalnızca Sahip görür.
      </p>
    </div>
  );
}

export function SourceEditor({
  sourceId,
  onSaved,
}: {
  sourceId?: number;
  onSaved: (source: ImportSource) => void;
}) {
  return sourceId === undefined ? (
    <EditorForm initial={emptyForm()} onSaved={onSaved} />
  ) : (
    <Saved id={sourceId} onSaved={onSaved} />
  );
}

export { ApiError };

/** How often the address is fetched on its own: a slider over `PERIOD_STEPS`. */
function ScheduleField({
  value,
  disabled,
  onChange,
}: {
  value: number | null;
  disabled: boolean;
  onChange: (minutes: number | null) => void;
}) {
  const position = Math.max(0, PERIOD_STEPS.indexOf(value as (typeof PERIOD_STEPS)[number]));
  return (
    <div className="space-y-1">
      <label htmlFor="source-schedule" className="block font-medium">
        Otomatik getirme aralığı
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <input
          id="source-schedule"
          type="range"
          min={0}
          max={PERIOD_STEPS.length - 1}
          step={1}
          className="h-11 w-full max-w-sm accent-primary disabled:opacity-50"
          value={position}
          aria-valuetext={scheduleLabel(value)}
          disabled={disabled}
          onChange={(e) => onChange(PERIOD_STEPS[Number(e.target.value)] ?? null)}
        />
        <span aria-hidden="true">{scheduleLabel(value)}</span>
      </div>
      <p className="text-muted-foreground">
        Adres girilince ayarlanabilir. En sola çekerseniz kapalıdır; en sık 5 dakikada bir, en
        seyrek 48 saatte bir getirilir. Her seferinde dosyanın tamamı indirilir; çok sık getirmeyi
        tedarikçiniz engelleyebilir. Otomatik getirme yalnızca var olan ürünleri günceller; yeni
        ürünler siz inceleyene kadar bekler. Güvenlik freni burada da geçerlidir.
      </p>
    </div>
  );
}
