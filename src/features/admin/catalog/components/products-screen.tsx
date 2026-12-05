import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { can, type Me } from "@/lib/api/me";
import { formatTry } from "@/lib/format";
import { type Confirmation, ConfirmDialog } from "../../components/confirm-dialog";
import { ConfirmDeleteDialog } from "../../components/delete-confirm";
import { reportBatch } from "../../components/report-batch";
import { type Column, columnHelper, DataTable, type RowAction } from "../../data-table/data-table";
import { useRowSelection } from "../../data-table/selection";
import { categoryLabels, statusLabel, statusTone } from "../labels";
import {
  categoriesQuery,
  type ProductListOut,
  type ProductStatus,
  type ProductsSearch,
  productsQuery,
  useBulkSetStatus,
  useDeleteProduct,
  useSetRowStatus,
} from "../queries";

const helper = columnHelper<ProductListOut>();

/** The two moves this list offers. Archiving and unarchiving stay in the editor. */
const MOVES = [
  { from: "draft", to: "published", label: "Yayınla", done: "yayınlandı", verb: "yayınlansın" },
  {
    from: "published",
    to: "draft",
    label: "Taslağa al",
    done: "taslağa alındı",
    verb: "taslağa alınsın",
  },
] as const;
type Move = (typeof MOVES)[number];

const rowId = (p: ProductListOut) => String(p.id);

const baseColumns: Column<ProductListOut>[] = [
  helper.accessor("title", {
    header: "Ürün",
    cell: (c) => (
      <Link
        to="/admin/products/$productId"
        params={{ productId: String(c.row.original.id) }}
        className="font-medium underline-offset-2 hover:underline"
      >
        {c.getValue()}
      </Link>
    ),
  }),
  helper.accessor((r) => r.category?.name ?? "—", {
    id: "category",
    header: "Kategori",
    enableSorting: false,
  }),
  helper.accessor("shelf_price", { header: "Fiyat", cell: (c) => formatTry(c.getValue()) }),
  helper.accessor("stock_total", { header: "Stok", enableSorting: false }),
  helper.accessor("variant_count", { header: "Varyant", enableSorting: false }),
  helper.accessor("status", {
    header: "Durum",
    cell: (c) => {
      const status = c.getValue() as ProductStatus;
      return <Badge tone={statusTone[status]}>{statusLabel(status)}</Badge>;
    },
  }),
];

export function ProductsScreen({
  search,
  me,
  onSearchChange,
}: {
  search: ProductsSearch;
  me: Me;
  onSearchChange: (patch: Partial<ProductsSearch>) => void;
}) {
  const { data, isFetching } = useSuspenseQuery(productsQuery(search));
  const { data: categories } = useSuspenseQuery(categoriesQuery);
  const deleteProduct = useDeleteProduct();
  const setStatus = useSetRowStatus();
  const bulkSetStatus = useBulkSetStatus();
  const selection = useRowSelection(search);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const manage = can(me, "manage_products");
  const mayDelete = can(me, "delete_catalogue");
  const [deleting, setDeleting] = useState<ProductListOut | null>(null);
  const chosen = data.items.filter((p) => selection.selected.has(rowId(p)));
  const fitting = (move: Move) => chosen.filter((p) => p.status === move.from);

  const confirmRow = (p: ProductListOut, move: Move) =>
    setConfirmation({
      title: move.label,
      message: `“${p.title}” ${move.verb} mı?`,
      run: async () => {
        await setStatus.mutateAsync({ id: p.id, status: move.to });
        toast.success(`Ürün ${move.done}.`);
      },
    });
  const confirmBatch = (move: Move) => {
    const ids = fitting(move).map((p) => p.id);
    setConfirmation({
      title: move.label,
      message: `${ids.length} ürün ${move.verb} mı?`,
      run: async () => {
        const results = await bulkSetStatus.mutateAsync({ ids, status: move.to });
        reportBatch(results, {
          selection,
          rowId: (r) => String(r.id),
          noun: "ürün",
          done: move.done,
        });
      },
    });
  };
  const rowActions = (p: ProductListOut): RowAction[] => [
    ...MOVES.filter((m) => manage && m.from === p.status).map((m) => ({
      label: m.label,
      onSelect: () => confirmRow(p, m),
    })),
    ...(mayDelete ? [{ label: "Sil", onSelect: () => setDeleting(p) }] : []),
  ];
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Ürünler</h1>
        {manage && (
          <Button size="sm" asChild>
            <Link to="/admin/products/new">
              <Plus aria-hidden className="size-4" />
              Yeni ürün
            </Link>
          </Button>
        )}
      </div>
      <DataTable
        data={data.items}
        columns={baseColumns}
        total={data.total}
        search={search}
        onSearchChange={onSearchChange}
        isFetching={isFetching}
        emptyMessage="Ürün bulunamadı."
        getRowId={rowId}
        getRowLabel={(row) => row.title}
        selection={manage ? selection : undefined}
        rowActions={manage || mayDelete ? rowActions : undefined}
        toolbar={
          <>
            <Select
              aria-label="Duruma göre filtrele"
              className="w-40"
              value={search.status ?? ""}
              onChange={(e) =>
                onSearchChange({
                  status: (e.target.value || undefined) as ProductStatus | undefined,
                  page: 1,
                })
              }
            >
              <option value="">Tüm durumlar</option>
              <option value="draft">Taslak</option>
              <option value="published">Yayında</option>
              <option value="archived">Arşivlenmiş</option>
            </Select>
            <Select
              aria-label="Kategoriye göre filtrele"
              className="w-56"
              value={search.category_id ?? ""}
              onChange={(e) =>
                onSearchChange({
                  category_id: e.target.value ? Number(e.target.value) : undefined,
                  page: 1,
                })
              }
            >
              <option value="">Tüm kategoriler</option>
              {categoryLabels(categories).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </Select>
          </>
        }
        batchBar={
          manage &&
          chosen.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-card p-2">
              <span>{chosen.length} ürün seçili</span>
              {MOVES.map((move) => (
                <Button
                  key={move.to}
                  size="sm"
                  variant={move.to === "published" ? "default" : "outline"}
                  disabled={fitting(move).length === 0}
                  onClick={() => confirmBatch(move)}
                >
                  {move.label} ({fitting(move).length}/{chosen.length})
                </Button>
              ))}
              <Button size="sm" variant="outline" onClick={() => selection.select([], {})}>
                Seçimi temizle
              </Button>
            </div>
          )
        }
      />
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
      <ConfirmDeleteDialog
        target={deleting && { key: deleting.id, name: deleting.title }}
        title="Ürünü sil"
        touches={deleting ? [`${deleting.variant_count} varyant`] : []}
        menuItemCount={deleting?.menu_item_count}
        run={async () => {
          if (deleting) await deleteProduct.mutateAsync(deleting.id);
        }}
        success="Ürün silindi."
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
