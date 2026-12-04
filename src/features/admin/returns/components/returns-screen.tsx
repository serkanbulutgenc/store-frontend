import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { can, type Me } from "@/lib/api/me";
import { formatDate } from "@/lib/format";
import { type Confirmation, ConfirmDialog } from "../../components/confirm-dialog";
import { reportBatch } from "../../components/report-batch";
import { type Column, columnHelper, DataTable, type RowAction } from "../../data-table/data-table";
import { useRowSelection } from "../../data-table/selection";
import { ActionDialog } from "../../forms/action-dialog";
import {
  type ReturnRow,
  type ReturnsSearch,
  returnsQuery,
  useApproveReturn,
  useRejectReturn,
  useReturnBatchApprove,
} from "../queries";
import {
  RETURN_STATUSES,
  returnReasonLabel,
  returnStatusLabel,
  returnStatusTone,
  STEP_LABEL,
} from "../rules";
import { rejectFormSchema } from "../schemas";

const helper = columnHelper<ReturnRow>();

/** The steps the list offers; receive and refund stay on the Order page. */
const ROW_ACTIONS = ["approve", "reject"] as const;
const APPROVE_NOTE = "Müşteriye e-posta gönderilir.";

const rowId = (r: ReturnRow) => String(r.id);
/** One Order can have several requests, so its number alone does not name a row. */
const rowLabel = (r: ReturnRow) => `${r.number} #${r.id}`;

const columns: Column<ReturnRow>[] = [
  helper.accessor("number", {
    header: "Sipariş",
    enableSorting: false,
    cell: (c) => (
      <Link
        to="/admin/orders/$number"
        params={{ number: c.getValue() }}
        className="font-mono text-xs underline-offset-2 hover:underline"
      >
        {c.getValue()}
      </Link>
    ),
  }),
  helper.accessor("requested_at", {
    header: "Talep tarihi",
    enableSorting: false,
    cell: (c) => formatDate(c.getValue()),
  }),
  helper.accessor("customer", { header: "Müşteri", enableSorting: false }),
  helper.accessor("item_count", { header: "Adet", enableSorting: false }),
  helper.accessor("reason", {
    header: "Neden",
    enableSorting: false,
    cell: (c) => returnReasonLabel(c.getValue()),
  }),
  helper.accessor("status", {
    header: "Durum",
    enableSorting: false,
    cell: (c) => (
      <Badge tone={returnStatusTone(c.getValue())}>{returnStatusLabel(c.getValue())}</Badge>
    ),
  }),
];

export function ReturnsScreen({
  search,
  me,
  onSearchChange,
}: {
  search: ReturnsSearch;
  me: Me;
  onSearchChange: (patch: Partial<ReturnsSearch>) => void;
}) {
  const { data, isFetching } = useSuspenseQuery(returnsQuery(search));
  const selection = useRowSelection(search);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [rejecting, setRejecting] = useState<ReturnRow | null>(null);
  const approve = useApproveReturn();
  const reject = useRejectReturn();
  const batch = useReturnBatchApprove();

  const mayManage = can(me, "manage_orders");
  const chosen = data.items.filter((r) => selection.selected.has(rowId(r)));
  const approvable = chosen.filter((r) => r.actions.includes("approve"));

  const confirmBatch = () =>
    setConfirmation({
      title: "İade taleplerini onayla",
      message: `${approvable.length} iade talebi onaylansın mı? ${APPROVE_NOTE}`,
      run: async () => {
        const results = await batch.mutateAsync(approvable.map((r) => r.id));
        reportBatch(results, {
          selection,
          rowId: (r) => String(r.id),
          noun: "iade talebi",
          done: "onaylandı",
        });
      },
    });

  const open: Record<(typeof ROW_ACTIONS)[number], (r: ReturnRow) => void> = {
    approve: (r) =>
      setConfirmation({
        title: "İade talebini onayla",
        message: `${r.number} siparişinin iade talebi onaylansın mı? ${APPROVE_NOTE}`,
        run: async () => {
          await approve.mutateAsync({ number: r.number, id: r.id });
          toast.success("İade talebi onaylandı.");
        },
      }),
    reject: setRejecting,
  };
  const rowActions = (r: ReturnRow): RowAction[] =>
    ROW_ACTIONS.filter((a) => r.actions.includes(a)).map((a) => ({
      label: STEP_LABEL[a],
      onSelect: () => open[a](r),
    }));

  return (
    <div className="space-y-3">
      <h1 className="text-lg font-semibold">İade talepleri</h1>
      <DataTable
        data={data.items}
        columns={columns}
        total={data.total}
        search={{ ...search, q: undefined, ordering: undefined }}
        onSearchChange={onSearchChange}
        isFetching={isFetching}
        searchable={false}
        emptyMessage="İade talebi yok."
        getRowId={rowId}
        getRowLabel={rowLabel}
        selection={mayManage ? selection : undefined}
        rowActions={mayManage ? rowActions : undefined}
        toolbar={
          <Select
            aria-label="Duruma göre filtrele"
            className="w-44"
            value={search.status ?? ""}
            onChange={(e) => onSearchChange({ status: e.target.value || undefined, page: 1 })}
          >
            <option value="">Tüm durumlar</option>
            {RETURN_STATUSES.map((s) => (
              <option key={s} value={s}>
                {returnStatusLabel(s)}
              </option>
            ))}
          </Select>
        }
        batchBar={
          mayManage &&
          chosen.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-card p-2">
              <span>{chosen.length} iade talebi seçili</span>
              <Button size="sm" disabled={approvable.length === 0} onClick={confirmBatch}>
                Onayla ({approvable.length}/{chosen.length})
              </Button>
              <Button size="sm" variant="outline" onClick={() => selection.select([], {})}>
                Seçimi temizle
              </Button>
            </div>
          )
        }
      />
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
      <ActionDialog
        open={rejecting !== null}
        title="İade talebini reddet"
        intro="Neden müşteriye e-postayla gönderilir."
        fields={[{ name: "reason", label: "Ret nedeni" }]}
        defaults={{ reason: "" }}
        schema={rejectFormSchema}
        success="İade talebi reddedildi."
        submit={(v) =>
          reject.mutateAsync({
            number: rejecting?.number as string,
            id: rejecting?.id as number,
            body: v,
          })
        }
        onClose={() => setRejecting(null)}
      />
    </div>
  );
}
