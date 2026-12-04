import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { isOwner, type Me } from "@/lib/api/me";
import { type Confirmation, ConfirmDialog } from "../components/confirm-dialog";
import { reportBatch } from "../components/report-batch";
import { useStepBackWhenEmpty } from "../components/row-actions";
import { StatusFilter } from "../components/row-list";
import { type Column, columnHelper, DataTable, type RowAction } from "../data-table/data-table";
import { useRowSelection } from "../data-table/selection";
import { CategoriesDialog } from "./categories-dialog";
import {
  contactCalls,
  filterCategoriesQuery,
  type ThreadSummary,
  threadsQuery,
  useBulkAssignToMe,
  useBulkSetThreadStatus,
  useContactMutation,
} from "./queries";
import {
  THREAD_STATUSES,
  type ThreadStatus,
  threadStatusLabel,
  threadStatusTone,
  waitingText,
} from "./rules";
import type { ContactSearch } from "./search";
import { formatWhen } from "./thread-parts";

const helper = columnHelper<ThreadSummary>();

const columns: Column<ThreadSummary>[] = [
  helper.display({
    id: "from",
    header: "Gönderen",
    cell: ({ row: { original: t } }) =>
      t.anonymised ? (
        <span className="text-muted-foreground">Anonimleştirildi</span>
      ) : (
        <>
          <span className="font-medium">{t.name}</span>
          <span className="block text-xs text-muted-foreground">{t.email}</span>
        </>
      ),
  }),
  helper.display({
    id: "subject",
    header: "Konu",
    cell: ({ row: { original: t } }) => (
      <Link
        to="/admin/contact/$threadId"
        params={{ threadId: String(t.id) }}
        className="block max-w-md hover:underline"
      >
        <span className="text-xs text-muted-foreground">
          {t.category}
          {t.order_number ? ` · ${t.order_number}` : ""}
        </span>
        <span className="block truncate">{t.snippet || "—"}</span>
      </Link>
    ),
  }),
  helper.display({
    id: "status",
    header: "Durum",
    cell: ({ row: { original: t } }) => (
      <div className="space-y-1">
        <Badge tone={threadStatusTone(t.status)}>{threadStatusLabel(t.status)}</Badge>
        {t.pending_reply_count > 0 && (
          <Badge tone="warn" className="ml-1">
            {waitingText(t.pending_reply_count)}
          </Badge>
        )}
      </div>
    ),
  }),
  helper.display({
    id: "assignee",
    header: "Atanan",
    cell: ({ row: { original: t } }) => t.assignee?.name ?? "—",
  }),
  helper.display({
    id: "activity",
    header: "Son hareket",
    cell: ({ row: { original: t } }) => formatWhen(t.last_activity_at),
  }),
];

const rowId = (t: ThreadSummary) => String(t.id);
/** Names repeat and anonymised threads have none, so the id is part of it. */
const rowLabel = (t: ThreadSummary) => `${t.anonymised ? "Anonimleştirildi" : t.name} #${t.id}`;

export function InboxScreen({
  search,
  me,
  onSearchChange,
}: {
  search: ContactSearch;
  me: Me;
  onSearchChange: (patch: Partial<ContactSearch>) => void;
}) {
  const owner = isOwner(me);
  const { data, isFetching } = useSuspenseQuery(threadsQuery(search, me.id));
  const categories = useQuery(filterCategoriesQuery(owner));
  const [managing, setManaging] = useState(false);
  useStepBackWhenEmpty(data, search.page, onSearchChange);
  const setStatus = useContactMutation((v: { id: number; status: ThreadStatus }) =>
    contactCalls.setStatus(v.id, v.status),
  );
  const assign = useContactMutation((id: number) => contactCalls.assign(id, me.id));
  const bulkSetStatus = useBulkSetThreadStatus();
  const bulkAssign = useBulkAssignToMe();
  const selection = useRowSelection(search);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const chosen = data.items.filter((t) => selection.selected.has(rowId(t)));
  const notIn = (status: ThreadStatus) => chosen.filter((t) => t.status !== status);
  const notMine = chosen.filter((t) => t.assignee?.id !== me.id);

  /** A row's own action: no dialog, the change is easy to undo. */
  async function runRow(change: () => Promise<unknown>, done: string) {
    try {
      await change();
      toast.success(done);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "İşlem yapılamadı.");
    }
  }
  const rowActions = (t: ThreadSummary): RowAction[] => [
    ...(t.assignee?.id === me.id
      ? []
      : [
          {
            label: "Bana ata",
            onSelect: () => runRow(() => assign.mutateAsync(t.id), "Yazışma size atandı."),
          },
        ]),
    ...THREAD_STATUSES.filter((s) => s !== t.status).map((status) => ({
      label: `Durum: ${threadStatusLabel(status)}`,
      onSelect: () =>
        runRow(() => setStatus.mutateAsync({ id: t.id, status }), "Durum güncellendi."),
    })),
  ];

  const report = (results: Awaited<ReturnType<typeof bulkAssign.mutateAsync>>, done: string) =>
    reportBatch(results, { selection, rowId: (r) => String(r.id), noun: "yazışma", done });
  const confirmStatusBatch = (status: ThreadStatus) => {
    const ids = notIn(status).map((t) => t.id);
    const label = threadStatusLabel(status);
    setConfirmation({
      title: `Durum: ${label}`,
      message: `${ids.length} yazışmanın durumu “${label}” yapılsın mı?`,
      run: async () =>
        report(await bulkSetStatus.mutateAsync({ ids, status }), `“${label}” durumuna alındı`),
    });
  };
  const confirmAssignBatch = () => {
    const ids = notMine.map((t) => t.id);
    const taken = notMine.filter((t) => t.assignee).length;
    const takeover = taken
      ? ` ${taken} tanesi başkasına atanmış; atamayı siz devralacaksınız.`
      : "";
    setConfirmation({
      title: "Bana ata",
      message: `${ids.length} yazışma size atansın mı?${takeover}`,
      run: async () => report(await bulkAssign.mutateAsync({ ids }), "size atandı"),
    });
  };
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">İletişim mesajları</h1>
        {owner && (
          <Button size="sm" variant="outline" onClick={() => setManaging(true)}>
            Kategoriler
          </Button>
        )}
      </div>
      <DataTable
        data={data.items}
        columns={columns}
        total={data.total}
        search={{ ...search, ordering: undefined }}
        onSearchChange={onSearchChange}
        isFetching={isFetching}
        emptyMessage="Mesaj yok."
        getRowId={rowId}
        getRowLabel={rowLabel}
        selection={selection}
        rowActions={rowActions}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <StatusFilter
              statuses={[...THREAD_STATUSES]}
              label={threadStatusLabel}
              value={search.status}
              onChange={(status) => onSearchChange({ status, page: 1 })}
            />
            <Select
              aria-label="Kategoriye göre filtrele"
              className="w-44"
              value={search.category ?? ""}
              onChange={(e) =>
                onSearchChange({
                  category: e.target.value ? Number(e.target.value) : undefined,
                  page: 1,
                })
              }
            >
              <option value="">Tüm kategoriler</option>
              {(categories.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <label className="flex items-center gap-1 text-sm">
              <input
                type="checkbox"
                checked={!!search.pending}
                onChange={(e) =>
                  onSearchChange({ pending: e.target.checked || undefined, page: 1 })
                }
              />
              Onay bekleyen yanıt
            </label>
            <label className="flex items-center gap-1 text-sm">
              <input
                type="checkbox"
                checked={!!search.mine}
                onChange={(e) => onSearchChange({ mine: e.target.checked || undefined, page: 1 })}
              />
              Bana atananlar
            </label>
            <Input
              type="date"
              aria-label="Başlangıç tarihi"
              className="w-40"
              value={search.from ?? ""}
              onChange={(e) => onSearchChange({ from: e.target.value || undefined, page: 1 })}
            />
            <Input
              type="date"
              aria-label="Bitiş tarihi"
              className="w-40"
              value={search.to ?? ""}
              onChange={(e) => onSearchChange({ to: e.target.value || undefined, page: 1 })}
            />
          </div>
        }
        batchBar={
          chosen.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-card p-2">
              <span>{chosen.length} yazışma seçili</span>
              <Button size="sm" disabled={notMine.length === 0} onClick={confirmAssignBatch}>
                Bana ata ({notMine.length}/{chosen.length})
              </Button>
              {THREAD_STATUSES.map((status) => (
                <Button
                  key={status}
                  size="sm"
                  variant="outline"
                  disabled={notIn(status).length === 0}
                  onClick={() => confirmStatusBatch(status)}
                >
                  Durum: {threadStatusLabel(status)} ({notIn(status).length}/{chosen.length})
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
      {owner && <CategoriesDialog open={managing} onClose={() => setManaging(false)} />}
    </div>
  );
}
