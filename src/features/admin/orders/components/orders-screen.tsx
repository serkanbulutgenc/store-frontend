import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { can, type Me } from "@/lib/api/me";
import { formatDate, formatTry } from "@/lib/format";
import { type Confirmation, ConfirmDialog } from "../../components/confirm-dialog";
import { type Column, columnHelper, DataTable, type RowAction } from "../../data-table/data-table";
import { useRowSelection } from "../../data-table/selection";
import { ActionDialog } from "../../forms/action-dialog";
import {
  carriersQuery,
  type OrderRow,
  type OrdersSearch,
  ordersQuery,
  useCancelOrder,
  useDeliverOrder,
  useMarkPaid,
  useOrderBatch,
  useShipOrder,
} from "../queries";
import {
  ACTION_LABEL,
  allowedActions,
  ORDER_STATUSES,
  orderStatusLabel,
  orderStatusTone,
  PAYMENT_STATUSES,
  type PaymentStatus,
  paymentLabel,
  paymentTone,
} from "../rules";
import { cancelFormSchema } from "../schemas";
import { BulkShipDialog } from "./bulk-ship-dialog";

const helper = columnHelper<OrderRow>();

/** The actions the row menu offers, in order. */
const ROW_ACTIONS = ["deliver", "ship", "mark_paid", "cancel"] as const;
const COD_NOTE = "Kapıda ödemeli siparişlerde tutar ödendi olarak kaydedilir.";

const rowId = (r: OrderRow) => r.number;

export function OrdersScreen({
  search,
  me,
  onSearchChange,
}: {
  search: OrdersSearch;
  me: Me;
  onSearchChange: (patch: Partial<OrdersSearch>) => void;
}) {
  const { data, isFetching } = useSuspenseQuery(ordersQuery(search));
  const carriers = useQuery(carriersQuery).data ?? [];
  const selection = useRowSelection(search);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  /** `batch` goes to the bulk endpoint; one row's own "Kargola" does not. */
  const [shipping, setShipping] = useState<{ numbers: string[]; batch: boolean } | null>(null);
  const [cancelling, setCancelling] = useState<OrderRow | null>(null);
  const markPaid = useMarkPaid();
  const ship = useShipOrder();
  const deliver = useDeliverOrder();
  const cancel = useCancelOrder();
  const batch = useOrderBatch();

  const chosen = data.items.filter((r) => selection.selected.has(r.number));
  const fitting = (action: string) => chosen.filter((r) => r.actions.includes(action));
  const payable = fitting("mark_paid");
  const shippable = fitting("ship");
  const deliverable = fitting("deliver");
  const mayPay = can(me, "mark_paid");
  const mayManage = can(me, "manage_orders");
  const bulk = mayPay || mayManage;

  /** Run a batch; what failed stays ticked, each with its reason. */
  async function runBatch(request: Parameters<typeof batch.mutateAsync>[0], done: string) {
    const results = await batch.mutateAsync(request);
    const failed = results.filter((r) => r.outcome === "failed");
    selection.select(
      failed.map((r) => r.number),
      Object.fromEntries(failed.map((r) => [r.number, r.message ?? "İşlem yapılamadı."])),
    );
    const message = `${results.length - failed.length} sipariş ${done}.`;
    if (failed.length) toast.error(`${message} ${failed.length} sipariş başarısız.`);
    else toast.success(message);
  }

  const confirmPayBatch = () =>
    setConfirmation({
      title: "Ödendi işaretle",
      message: `${payable.length} sipariş tam tutarıyla ödendi olarak işaretlensin mi?`,
      run: () =>
        runBatch(
          {
            action: "pay",
            body: { items: payable.map((r) => ({ number: r.number, amount: r.total })) },
          },
          "ödendi olarak işaretlendi",
        ),
    });
  const confirmDeliverBatch = () =>
    setConfirmation({
      title: "Teslim edildi",
      message: `${deliverable.length} sipariş teslim edildi olarak işaretlensin mi? ${COD_NOTE}`,
      run: () =>
        runBatch(
          { action: "deliver", body: { numbers: deliverable.map(rowId) } },
          "teslim edildi olarak işaretlendi",
        ),
    });

  const open: Record<(typeof ROW_ACTIONS)[number], (r: OrderRow) => void> = {
    deliver: (r) =>
      setConfirmation({
        title: "Teslim edildi",
        message: `${r.number} teslim edildi olarak işaretlensin mi? ${COD_NOTE}`,
        run: async () => {
          await deliver.mutateAsync({ number: r.number });
          toast.success("Sipariş teslim edildi olarak işaretlendi.");
        },
      }),
    ship: (r) => setShipping({ numbers: [r.number], batch: false }),
    mark_paid: (r) =>
      setConfirmation({
        title: "Ödendi işaretle",
        message: `${r.number} için ${formatTry(r.total)} ödeme alındı olarak kaydedilsin mi?`,
        run: async () => {
          await markPaid.mutateAsync({ number: r.number, body: { amount: r.total } });
          toast.success("Ödeme kaydedildi.");
        },
      }),
    cancel: setCancelling,
  };
  const rowActions = (r: OrderRow): RowAction[] => {
    const allowed = allowedActions(me, r);
    return ROW_ACTIONS.filter((a) => allowed.includes(a)).map((a) => ({
      label: ACTION_LABEL[a],
      onSelect: () => open[a](r),
    }));
  };

  const columns: Column<OrderRow>[] = [
    helper.accessor("number", {
      header: "Sipariş",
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
    helper.accessor((r) => r.placed_at, {
      id: "date_placed",
      header: "Tarih",
      cell: (c) => formatDate(c.row.original.placed_at),
    }),
    helper.accessor("customer", { header: "Müşteri", enableSorting: false }),
    helper.accessor("item_count", { header: "Adet", enableSorting: false }),
    helper.accessor((r) => r.total, {
      id: "total_incl_tax",
      header: "Toplam",
      cell: (c) => formatTry(c.row.original.total),
    }),
    helper.accessor("status", {
      header: "Durum",
      enableSorting: false,
      cell: (c) => (
        <Badge tone={orderStatusTone(c.getValue())}>{orderStatusLabel(c.getValue())}</Badge>
      ),
    }),
    helper.accessor("payment_status", {
      header: "Ödeme",
      enableSorting: false,
      cell: (c) => {
        const p = c.getValue() as PaymentStatus;
        return <Badge tone={paymentTone[p]}>{paymentLabel(p)}</Badge>;
      },
    }),
  ];

  return (
    <div className="space-y-3">
      <h1 className="text-lg font-semibold">Siparişler</h1>
      <DataTable
        data={data.items}
        columns={columns}
        total={data.total}
        search={search}
        onSearchChange={onSearchChange}
        isFetching={isFetching}
        emptyMessage="Sipariş bulunamadı."
        getRowId={rowId}
        selection={bulk ? selection : undefined}
        rowActions={bulk ? rowActions : undefined}
        toolbar={
          <>
            <Select
              aria-label="Duruma göre filtrele"
              className="w-44"
              value={search.status ?? ""}
              onChange={(e) => onSearchChange({ status: e.target.value || undefined, page: 1 })}
            >
              <option value="">Tüm durumlar</option>
              {ORDER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {orderStatusLabel(s)}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Ödeme durumuna göre filtrele"
              className="w-44"
              value={search.payment_status ?? ""}
              onChange={(e) =>
                onSearchChange({ payment_status: e.target.value || undefined, page: 1 })
              }
            >
              <option value="">Tüm ödemeler</option>
              {PAYMENT_STATUSES.map((p) => (
                <option key={p} value={p}>
                  {paymentLabel(p)}
                </option>
              ))}
            </Select>
          </>
        }
      />
      {bulk && chosen.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-card p-2">
          <span>{chosen.length} sipariş seçili</span>
          {mayPay && (
            <Button size="sm" disabled={payable.length === 0} onClick={confirmPayBatch}>
              Ödendi işaretle ({payable.length}/{chosen.length})
            </Button>
          )}
          {mayManage && (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={shippable.length === 0}
                onClick={() => setShipping({ numbers: shippable.map(rowId), batch: true })}
              >
                Kargola ({shippable.length}/{chosen.length})
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={deliverable.length === 0}
                onClick={confirmDeliverBatch}
              >
                Teslim edildi ({deliverable.length}/{chosen.length})
              </Button>
            </>
          )}
          <Button size="sm" variant="outline" onClick={() => selection.select([], {})}>
            Seçimi temizle
          </Button>
        </div>
      )}
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
      <BulkShipDialog
        open={shipping !== null}
        numbers={shipping?.numbers ?? []}
        carriers={carriers}
        ship={async (carrier, items) => {
          if (shipping?.batch) {
            await runBatch({ action: "ship", body: { carrier, items } }, "kargolandı");
            return;
          }
          for (const { number, tracking_number } of items) {
            await ship.mutateAsync({ number, body: { carrier, tracking_number } });
            toast.success("Sipariş kargolandı.");
          }
        }}
        onClose={() => setShipping(null)}
      />
      <ActionDialog
        open={cancelling !== null}
        title={`${cancelling?.number ?? ""} siparişini iptal et`}
        intro={
          cancelling?.payment_status === "paid"
            ? "Sipariş ödenmiş; iptalden sonra iade ödemesi kaydetmeniz gerekir."
            : "Ayrılan stok serbest bırakılır."
        }
        fields={[{ name: "reason", label: "Gerekçe" }]}
        defaults={{ reason: "" }}
        schema={cancelFormSchema}
        success="Sipariş iptal edildi."
        submit={(v) => cancel.mutateAsync({ number: cancelling?.number as string, body: v })}
        onClose={() => setCancelling(null)}
      />
    </div>
  );
}
