import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { adminApi } from "@/lib/api/clients";
import { ApiError } from "@/lib/api/errors";
import type { Me } from "@/lib/api/me";
import { formatDate } from "@/lib/format";
import {
  publishNotes,
  RowNotes,
  RowNotesContext,
  useContentBatch,
} from "../components/content-batch";
import { publishCheck, rowMoves, StatusRowMenu } from "../components/status-row-menu";
import { type Column, columnHelper, DataTable } from "../data-table/data-table";
import { useRowSelection } from "../data-table/selection";
import { VitrinTabs } from "../homepage/vitrin-tabs";
import { DeleteBannerDialog } from "./delete-banner-button";
import {
  type BannerOut,
  type BannerRow,
  bannerKeys,
  bannerQuery,
  bannersQuery,
  useBannerActions,
  useBannerBatch,
} from "./queries";
import {
  availableActions,
  canDelete,
  completeness,
  isImageSlot,
  MESSAGE_MAX,
  SLOT_KEYS,
  type Slot,
  STATUSES,
  slotLabel,
  statusLabel,
  statusTone,
  warnings,
} from "./rules";
import type { BannerSearch } from "./search";

const range = (start: string | null, end: string | null) =>
  start || end ? `${start ? formatDate(start) : "…"} – ${end ? formatDate(end) : "…"}` : "—";

const bannerName = (b: BannerRow) => b.message || `${slotLabel(b.slot)} #${b.id}`;

const helper = columnHelper<BannerRow>();
const rowId = (b: BannerRow) => String(b.id);

const movesOf = (b: BannerRow, owner: boolean, userId: number) =>
  availableActions(
    { status: b.status as never, hasPendingChange: b.has_pending_change },
    { owner, submitter: b.submitted_by?.id === userId },
  );

/** What the editor would warn about before this Banner goes live. */
const publishWarnings = (b: BannerOut) => {
  const missing = completeness(b);
  return [
    missing.length > 0 ? `Mağazada görünmesi için eksik: ${missing.join(" ")}` : null,
    warnings(b).join(" "),
  ];
};

/** A cell function is a component to the table: build these once, or an open menu or dialog
 * is thrown away on the next render. */
const columnsFor = (owner: boolean, userId: number): Column<BannerRow>[] => [
  helper.display({
    id: "banner",
    header: "Banner",
    cell: ({ row: { original: b } }) => (
      <>
        <Link
          to="/admin/banners/$bannerId"
          params={{ bannerId: String(b.id) }}
          className="font-medium underline-offset-2 hover:underline"
        >
          {bannerName(b)}
        </Link>
        {b.category && (
          <span className="block text-xs text-muted-foreground">{b.category.name}</span>
        )}
        <RowNotes id={rowId(b)} />
      </>
    ),
  }),
  helper.display({
    id: "slot",
    header: "Alan",
    cell: ({ row: { original: b } }) => slotLabel(b.slot),
  }),
  helper.display({
    id: "status",
    header: "Durum",
    cell: ({ row: { original: b } }) => (
      <div className="flex flex-wrap gap-1">
        <Badge tone={statusTone(b.status)}>{statusLabel(b.status)}</Badge>
        {b.has_pending_change && <Badge tone="warn">Bekleyen değişiklik</Badge>}
      </div>
    ),
  }),
  helper.display({
    id: "position",
    header: "Sıra",
    cell: ({ row: { original: b } }) => b.position,
  }),
  helper.display({
    id: "dates",
    header: "Tarihler",
    cell: ({ row: { original: b } }) => range(b.starts_at, b.ends_at),
  }),
  helper.display({
    id: "actions",
    header: "",
    cell: ({ row: { original: b } }) => (
      <div className="flex justify-end">
        <BannerRowMenu owner={owner} userId={userId} row={b} />
      </div>
    ),
  }),
];

export function BannersScreen({
  me,
  search,
  onSearchChange,
  owner,
}: {
  me: Me;
  owner: boolean;
  search: BannerSearch;
  onSearchChange: (patch: Partial<BannerSearch>) => void;
}) {
  const { data } = useSuspenseQuery(bannersQuery(search.status, search.slot));
  const [creating, setCreating] = useState(false);
  const columns = useMemo(() => columnsFor(owner, me.id), [owner, me.id]);
  const selection = useRowSelection(search);
  const runBatch = useBannerBatch();
  const qc = useQueryClient();
  const batch = useContentBatch({
    rows: data,
    rowId,
    movesOf: (b) => rowMoves(movesOf(b, owner, me.id)).map((m) => m.action),
    owner,
    noun: "banner",
    selection,
    run: (action, rows) => runBatch({ action, ids: rows.map((b) => b.id) }),
    listKey: search,
    notesAfterPublish: (ids) =>
      publishNotes(
        ids,
        (id) => qc.fetchQuery({ ...bannerQuery(Number(id)), staleTime: 0, retry: false }),
        "Banner",
        publishWarnings,
      ),
  });
  return (
    <div className="space-y-3">
      <VitrinTabs me={me} active={search.slot ?? null} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <h1 className="text-lg font-semibold">{search.slot ? "Vitrin" : "Banner'lar"}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Duruma göre filtrele"
            className="w-48"
            value={search.status ?? ""}
            onChange={(e) =>
              onSearchChange({ status: (e.target.value || undefined) as BannerSearch["status"] })
            }
          >
            <option value="">Tüm durumlar</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </Select>
          <Button size="sm" onClick={() => setCreating(true)}>
            Yeni banner
          </Button>
        </div>
      </div>
      <RowNotesContext value={batch.notes}>
        <DataTable
          paging="client"
          data={data}
          columns={columns}
          search={search}
          onSearchChange={onSearchChange}
          getRowId={rowId}
          selection={selection}
          batchBar={batch.batchBar}
          getRowLabel={bannerName}
          emptyMessage="Banner yok."
        />
      </RowNotesContext>
      {batch.dialog}
      <Dialog open={creating} onClose={() => setCreating(false)} title="Yeni banner">
        {creating && (
          <CreateForm
            initialSlot={search.slot ?? "category_top"}
            onClose={() => setCreating(false)}
          />
        )}
      </Dialog>
    </div>
  );
}

/** The editor's status moves, on the list row. */
function BannerRowMenu({ owner, userId, row }: { owner: boolean; userId: number; row: BannerRow }) {
  const name = bannerName(row);
  const { move } = useBannerActions(row.id);
  const navigate = useNavigate();
  const edit = () =>
    navigate({ to: "/admin/banners/$bannerId", params: { bannerId: String(row.id) } });
  const [publishing, setPublishing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const deletable = canDelete(
    { status: row.status as never, hasPendingChange: row.has_pending_change },
    { owner, submitter: false },
  );
  // The editor's warnings need the images, which the list does not carry.
  const detail = useQuery({
    ...bannerQuery(row.id),
    enabled: publishing,
    staleTime: 0,
    refetchInterval: false,
    retry: false,
  });
  const check = publishCheck(publishing, detail, "Banner", publishWarnings);
  const moves = movesOf(row, owner, userId);
  return (
    <>
      <StatusRowMenu
        name={name}
        before={[{ label: "Düzenle", onSelect: () => void edit() }]}
        moves={rowMoves(moves)}
        run={(action) => move({ action })}
        {...check}
        after={deletable ? [{ label: "Sil", onSelect: () => setDeleting(true) }] : []}
        onConfirming={(action) => setPublishing(action === "publish")}
      />
      <DeleteBannerDialog
        id={row.id}
        name={name}
        open={deleting}
        onClose={() => setDeleting(false)}
      />
    </>
  );
}

/** A slot (and, for the announcement bar, its message) is all a draft needs; the rest is
 * set on its own page. */
function CreateForm({ initialSlot, onClose }: { initialSlot: Slot; onClose: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [slot, setSlot] = useState<Slot>(initialSlot);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const textual = !isImageSlot(slot);
  const create = useMutation({
    mutationFn: async () =>
      (
        await adminApi.POST("/api/admin/banners", {
          body: { slot, message: textual ? message.trim() : "", link: "", position: 0 },
        })
      ).data,
    onSuccess: async (created) => {
      await qc.invalidateQueries({ queryKey: bannerKeys.all });
      onClose();
      if (created)
        await navigate({
          to: "/admin/banners/$bannerId",
          params: { bannerId: String(created.id) },
        });
    },
    onError: (e) => setError(e instanceof ApiError ? e.message : "Beklenmeyen bir hata oluştu."),
  });
  return (
    <form
      className="space-y-3 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        create.mutate();
      }}
    >
      <div className="space-y-1">
        <label htmlFor="banner-slot" className="block font-medium">
          Alan
        </label>
        <Select id="banner-slot" value={slot} onChange={(e) => setSlot(e.target.value as Slot)}>
          {SLOT_KEYS.map((s) => (
            <option key={s} value={s}>
              {slotLabel(s)}
            </option>
          ))}
        </Select>
      </div>
      {textual && (
        <div className="space-y-1">
          <label htmlFor="banner-message" className="block font-medium">
            Mesaj
          </label>
          <Input
            id="banner-message"
            value={message}
            maxLength={MESSAGE_MAX}
            onChange={(e) => setMessage(e.target.value)}
          />
        </div>
      )}
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Vazgeç
        </Button>
        <Button
          type="submit"
          size="sm"
          disabled={create.isPending || (textual && message.trim() === "")}
        >
          Oluştur
        </Button>
      </div>
    </form>
  );
}
