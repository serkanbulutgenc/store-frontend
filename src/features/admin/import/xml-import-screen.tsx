import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { categoryLabels } from "../catalog/labels";
import { categoriesQuery, coloursQuery, productClassesQuery } from "../catalog/queries";
import {
  runQuery,
  sourceQuery,
  usePreviewFetch,
  usePreviewXml,
  useSaveMatches,
  useStartFetchRun,
  useStartRun,
} from "./queries";
import { hostOf } from "./source-form";
import {
  changeText,
  defaultTicked,
  type FileValue,
  isTickable,
  type MatchDraft,
  matchesBody,
  OUTCOME_LABEL,
  type PlannedItem,
  type Preview,
  STATUS_LABEL,
  summariseRun,
  tickableCodes,
  toggleCode,
} from "./xml-import";

const message = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

const EMPTY_DRAFT: MatchDraft = { categories: {}, colours: {}, sizes: {} };
const TONE = { new: "good", linked: "neutral", known: "neutral", skipped: "warn" } as const;

const unmatched = (values: FileValue[]) => values.filter((v) => !v.matched);

function MatchRow({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-[1fr_2fr] sm:items-center">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <div className="flex gap-2">{children}</div>
    </div>
  );
}

function Matching({
  preview,
  busy,
  onSave,
}: {
  preview: Preview;
  busy: boolean;
  onSave: (draft: MatchDraft) => void;
}) {
  const { data: categories } = useSuspenseQuery(categoriesQuery);
  const { data: colours } = useSuspenseQuery(coloursQuery);
  const { data: classes } = useSuspenseQuery(productClassesQuery);
  const [draft, setDraft] = useState<MatchDraft>(EMPTY_DRAFT);
  const open = {
    categories: unmatched(preview.values.categories),
    colours: unmatched(preview.values.colours),
    sizes: unmatched(preview.values.sizes),
  };
  if (open.categories.length + open.colours.length + open.sizes.length === 0) return null;
  const sizes = [...new Set(classes.flatMap((c) => c.sizes))];
  const labels = categoryLabels(categories);

  return (
    <section className="space-y-3">
      <h2 className="font-semibold">Eşleşmeyen değerler</h2>
      <p className="text-muted-foreground">
        Dosyadaki değerleri mağazanınkilerle eşleyin; eşleşmeler kaynakla birlikte kaydedilir.
        Eşleşmeyen değeri olan ürünler atlanır.
      </p>
      {open.categories.map((v) => {
        const pick = draft.categories[v.value] ?? { category: null, product_class: null };
        const set = (changes: Partial<typeof pick>) =>
          setDraft((d) => ({
            ...d,
            categories: { ...d.categories, [v.value]: { ...pick, ...changes } },
          }));
        return (
          <MatchRow
            key={v.value}
            id={`cat-${v.value}`}
            label={`Kategori: ${v.value} (${v.count} ürün)`}
          >
            <Select
              id={`cat-${v.value}`}
              value={pick.category ?? ""}
              onChange={(e) => set({ category: e.target.value ? Number(e.target.value) : null })}
            >
              <option value="">Seçin</option>
              {labels.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </Select>
            <Select
              aria-label={`Ürün sınıfı (${v.value})`}
              value={pick.product_class ?? ""}
              onChange={(e) =>
                set({ product_class: e.target.value ? Number(e.target.value) : null })
              }
            >
              <option value="">Kaynağın varsayılan sınıfı</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </MatchRow>
        );
      })}
      {open.colours.map((v) => (
        <MatchRow
          key={v.value}
          id={`col-${v.value}`}
          label={`Renk: ${v.value} (${v.count} varyant)`}
        >
          <Select
            id={`col-${v.value}`}
            value={draft.colours[v.value] ?? ""}
            onChange={(e) =>
              setDraft((d) => ({
                ...d,
                colours: {
                  ...d.colours,
                  [v.value]: e.target.value ? Number(e.target.value) : null,
                },
              }))
            }
          >
            <option value="">Seçin</option>
            {colours
              .filter((c) => c.is_active)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </Select>
        </MatchRow>
      ))}
      {open.sizes.map((v) => (
        <MatchRow
          key={v.value}
          id={`size-${v.value}`}
          label={`Beden: ${v.value} (${v.count} varyant)`}
        >
          <Select
            id={`size-${v.value}`}
            value={draft.sizes[v.value] ?? ""}
            onChange={(e) =>
              setDraft((d) => ({ ...d, sizes: { ...d.sizes, [v.value]: e.target.value || null } }))
            }
          >
            <option value="">Seçin</option>
            {sizes.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </Select>
        </MatchRow>
      ))}
      <Button type="button" disabled={busy} onClick={() => onSave(draft)}>
        Eşleşmeleri kaydet
      </Button>
    </section>
  );
}

function ItemNotes({ item, theirStock }: { item: PlannedItem; theirStock: boolean }) {
  const stock = item.variants.filter((v) => v.file_stock != null);
  return (
    <div className="space-y-0.5 text-xs">
      {item.reasons.map((r) => (
        <p key={r} className={item.status === "skipped" ? "text-red-700" : "text-muted-foreground"}>
          {r}
        </p>
      ))}
      {item.description_cut && (
        <p className="text-red-700">Açıklama kısaltıldı: 5000 karakteri aşıyordu.</p>
      )}
      {item.changes.map((c) => (
        <p key={`${c.field}-${c.variant ?? ""}`}>{changeText(c)}</p>
      ))}
      {item.new_variants.length > 0 && (
        <p className="text-muted-foreground">
          Yeni varyant, eklenmez: {item.new_variants.join(", ")}
        </p>
      )}
      {item.missing_variants.length > 0 && (
        <p className="text-muted-foreground">
          Dosyada olmayan varyant: {item.missing_variants.join(", ")}
        </p>
      )}
      {item.brand_is_new && <p>Yeni marka: {item.brand}</p>}
      {item.photo_count > 0 && (
        <p className="text-muted-foreground">{`${item.photo_count} fotoğraf indirilecek`}</p>
      )}
      {stock.length > 0 && (
        <p className="text-muted-foreground">
          {theirStock ? "Onların stoğu (bilgi)" : "Girilecek stok"}:{" "}
          {stock.map((v) => `${v.colour} ${v.size}: ${v.file_stock}`).join(", ")}
        </p>
      )}
    </div>
  );
}

function MissingItems({ items }: { items: { code: string; title: string }[] }) {
  if (items.length === 0) return null;
  return (
    <section className="space-y-1">
      <h2 className="font-semibold">Dosyada olmayan ürünler</h2>
      <p className="text-muted-foreground">
        Daha önce bu kaynaktan alınmış ama bu dosyada yok. Bunlar değiştirilmez: yayından
        kaldırılmaz, stokları sıfırlanmaz.
      </p>
      <ul className="list-disc pl-5">
        {items.map((m) => (
          <li key={m.code}>
            <span className="font-mono text-xs">{m.code}</span> {m.title}
          </li>
        ))}
      </ul>
    </section>
  );
}

function BrakeNotice({ reasons }: { reasons: string[] }) {
  return (
    <div role="alert" className="space-y-1 rounded-md border border-red-300 bg-red-50 p-3">
      <p className="font-semibold text-red-800">
        Güvenlik freni: bu dosyayla hiçbir şey uygulanmaz.
      </p>
      <ul className="list-disc pl-5 text-red-800">
        {reasons.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
    </div>
  );
}

function RunReport({
  sourceId,
  runId,
  onReset,
}: {
  sourceId: number;
  runId: number;
  onReset: () => void;
}) {
  const { data: run } = useQuery(runQuery(sourceId, runId));
  if (!run) return <p>İçe aktarma başlatılıyor…</p>;
  const finished = run.status === "done" || run.status === "failed" || run.status === "stopped";
  const counts = summariseRun(run.results);
  const parts = [
    counts.created && `${counts.created} taslak olarak açıldı`,
    counts.linked && `${counts.linked} bağlandı`,
    counts.skipped && `${counts.skipped} alınmadı`,
    counts.failed && `${counts.failed} hata`,
  ].filter(Boolean);
  return (
    <section className="space-y-3">
      <h2 className="font-semibold">İçe aktarma</h2>
      {run.status === "stopped" ? (
        <div className="space-y-1">
          <p role="status" className="font-medium">
            İçe aktarma durduruldu.
          </p>
          <ul className="list-disc pl-5 text-red-700">
            {run.stopped_reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <p>Hiçbir şey değiştirilmedi.</p>
        </div>
      ) : !finished ? (
        <p role="status">
          {run.done >= run.total
            ? `Fotoğraflar indiriliyor… ${run.photos_done}/${run.photos_total}`
            : `İçe aktarılıyor… ${run.done}/${run.total}`}
        </p>
      ) : (
        <p role="status">
          {run.status === "failed" ? "İçe aktarma durdu. " : "Bitti. "}
          {parts.join(" · ")}
        </p>
      )}
      {run.results.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kod</TableHead>
              <TableHead>Ürün</TableHead>
              <TableHead>Sonuç</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {run.results.map((r) => (
              <TableRow key={r.code}>
                <TableCell className="font-mono text-xs">{r.code}</TableCell>
                <TableCell>{r.title}</TableCell>
                <TableCell>
                  <div>{OUTCOME_LABEL[r.outcome] ?? r.outcome}</div>
                  {r.reason && <div className="text-xs text-red-700">{r.reason}</div>}
                  {(r.updated ?? []).length > 0 && (
                    <div className="text-xs text-muted-foreground">
                      {(r.updated ?? []).join(", ")}
                    </div>
                  )}
                  {(r.photos ?? 0) > 0 && (
                    <div className="text-xs text-muted-foreground">{`${r.photos} fotoğraf eklendi`}</div>
                  )}
                  {(r.photo_problems ?? []).map((problem) => (
                    <div key={problem} className="text-xs text-red-700">
                      {problem}
                    </div>
                  ))}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <MissingItems items={run.missing} />
      {finished && (
        <Button type="button" variant="outline" onClick={onReset}>
          Yeni dosya
        </Button>
      )}
    </section>
  );
}

/** Upload a file for a saved source, match its values, tick what to bring in, and watch the run. */
export function XmlImportScreen({ sourceId }: { sourceId: number }) {
  const { data: source } = useSuspenseQuery(sourceQuery(sourceId));
  const [file, setFile] = useState<File | null>(null);
  const [fromUrl, setFromUrl] = useState(false); // the file is read from the source's address
  const [problem, setProblem] = useState<string | null>(null);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [runId, setRunId] = useState<number | null>(null);
  const previewMutation = usePreviewXml(sourceId);
  const previewFetch = usePreviewFetch(sourceId);
  const saveMatches = useSaveMatches(sourceId);
  const start = useStartRun(sourceId);
  const startFetch = useStartFetchRun(sourceId);
  const preview = (fromUrl ? previewFetch : previewMutation).data;
  const host = hostOf(source.url ?? "");

  async function look(next: File | null) {
    setProblem(null);
    setTicked(new Set());
    try {
      const data = next
        ? await previewMutation.mutateAsync(next)
        : await previewFetch.mutateAsync();
      // Updates of what was imported before are ticked up front; a tripped brake ticks nothing.
      setTicked(data.brake.tripped ? new Set() : defaultTicked(data.items));
    } catch (err) {
      setProblem(message(err, next ? "Dosya okunamadı." : "Dosya adresten alınamadı."));
    }
  }

  function pick(chosen: File | undefined) {
    if (!chosen) return;
    setFile(chosen);
    setFromUrl(false);
    setRunId(null);
    void look(chosen);
  }

  function fetchNow() {
    setFile(null);
    setFromUrl(true);
    setRunId(null);
    void look(null);
  }

  async function saveAndLook(draft: MatchDraft) {
    if (!file && !fromUrl) return;
    setProblem(null);
    try {
      await saveMatches.mutateAsync(matchesBody(source, draft));
    } catch (err) {
      return setProblem(message(err, "Eşleşmeler kaydedilemedi."));
    }
    await look(fromUrl ? null : file);
  }

  async function run() {
    if ((!file && !fromUrl) || ticked.size === 0) return;
    setProblem(null);
    try {
      const codes = [...ticked];
      const created = fromUrl
        ? await startFetch.mutateAsync({ codes })
        : await start.mutateAsync({ file: file as File, codes });
      setRunId(created.id);
    } catch (err) {
      setProblem(message(err, "İçe aktarma başlatılamadı."));
    }
  }

  function reset() {
    setFile(null);
    setFromUrl(false);
    setRunId(null);
    setTicked(new Set());
    previewMutation.reset();
    previewFetch.reset();
  }

  const items = preview?.items ?? [];
  const braked = preview?.brake.tripped ?? false;
  const all = tickableCodes(items);
  const theirStock = source.stock_mode !== "mine";

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-lg font-semibold">{source.name}: içe aktar</h1>
        <Link
          to="/admin/import-sources"
          className="text-muted-foreground underline-offset-2 hover:underline"
        >
          XML kaynakları
        </Link>
      </div>

      {source.waiting_new > 0 && (
        <p role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3">
          {source.waiting_new} yeni ürün inceleme bekliyor: otomatik getirme bunları eklemez.
          Aşağıdan dosyayı seçip ya da adresten getirip onaylayın.
        </p>
      )}

      <div className="space-y-1">
        <label htmlFor="xml-file" className="block font-medium">
          XML dosyası
        </label>
        <input
          id="xml-file"
          type="file"
          accept=".xml,text/xml,application/xml"
          className="block"
          onChange={(e) => pick(e.target.files?.[0])}
        />
        {source.url && (
          <div className="flex items-center gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={previewFetch.isPending}
              onClick={fetchNow}
            >
              Adresten getir
            </Button>
            {host && <span className="text-muted-foreground">{host}</span>}
          </div>
        )}
      </div>

      {problem && (
        <p role="alert" className="whitespace-pre-line text-red-700">
          {problem}
        </p>
      )}

      {preview && runId === null && (
        <>
          <p>
            {(["new", "linked", "update", "unchanged", "skipped"] as const)
              .map((s) => `${STATUS_LABEL[s]} ${preview.counts[s]}`)
              .join(" · ")}
          </p>
          {braked && <BrakeNotice reasons={preview.brake.reasons} />}
          <Matching
            key={items.length + JSON.stringify(preview.values)}
            preview={preview}
            busy={saveMatches.isPending || previewMutation.isPending || previewFetch.isPending}
            onSave={saveAndLook}
          />
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8">
                  <input
                    type="checkbox"
                    aria-label="Hepsini seç"
                    disabled={braked}
                    checked={all.length > 0 && all.every((c) => ticked.has(c))}
                    onChange={(e) => setTicked(new Set(e.target.checked ? all : []))}
                  />
                </TableHead>
                <TableHead>Ürün</TableHead>
                <TableHead>Durum</TableHead>
                <TableHead>Kategori / sınıf</TableHead>
                <TableHead>Fiyat</TableHead>
                <TableHead>Notlar</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={item.code}>
                  <TableCell>
                    {isTickable(item) && (
                      <input
                        type="checkbox"
                        aria-label={`Seç: ${item.title}`}
                        disabled={braked}
                        checked={ticked.has(item.code)}
                        onChange={() => setTicked((t) => toggleCode(t, item.code))}
                      />
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">{item.title}</div>
                    <div className="font-mono text-xs text-muted-foreground">{item.code}</div>
                  </TableCell>
                  <TableCell>
                    <Badge tone={TONE[item.status as keyof typeof TONE] ?? "neutral"}>
                      {STATUS_LABEL[item.status] ?? item.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {item.category ? `${item.category} / ${item.product_class}` : "—"}
                  </TableCell>
                  <TableCell>{item.price ? `${item.price} TL` : "—"}</TableCell>
                  <TableCell>
                    <ItemNotes item={item} theirStock={theirStock} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <MissingItems items={preview.missing} />
          <Button
            type="button"
            disabled={braked || ticked.size === 0 || start.isPending || startFetch.isPending}
            onClick={run}
          >
            {`İçe aktar (${ticked.size})`}
          </Button>
        </>
      )}

      {runId !== null && <RunReport sourceId={sourceId} runId={runId} onReset={reset} />}
    </div>
  );
}
