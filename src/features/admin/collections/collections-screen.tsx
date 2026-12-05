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
import { can, type Me } from "@/lib/api/me";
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
import {
  type CollectionOut,
  type CollectionRow,
  collectionKeys,
  collectionQuery,
  collectionsQuery,
  useCollectionActions,
  useCollectionBatch,
} from "./queries";
import {
  availableActions,
  COLLECTION_STATUSES,
  collectionStatusLabel,
  collectionStatusTone,
  emptyWarning,
} from "./rules";
import type { CollectionSearch } from "./search";

const helper = columnHelper<CollectionRow>();
const rowId = (c: CollectionRow) => String(c.id);

const movesOf = (c: CollectionRow, owner: boolean, userId: number) =>
  availableActions(
    { status: c.status as never, hasPendingChange: c.has_pending_change },
    { owner, submitter: c.submitted_by?.id === userId },
  );

/** The empty-Collection warning, about the version that goes live. */
const publishWarnings = (c: CollectionOut) => [
  emptyWarning([{ action: "publish" }], (c.pending_change ?? c).products),
];

/** A cell function is a component to the table: build these once, or an open menu or dialog
 * is thrown away on the next render. */
const columnsFor = (owner: boolean, userId: number): Column<CollectionRow>[] => [
  helper.display({
    id: "name",
    header: "Ad",
    cell: ({ row: { original: c } }) => (
      <>
        <Link
          to="/admin/collections/$collectionId"
          params={{ collectionId: String(c.id) }}
          className="font-medium underline-offset-2 hover:underline"
        >
          {c.name}
        </Link>
        <span className="block font-mono text-xs text-muted-foreground">/collections/{c.slug}</span>
        <RowNotes id={rowId(c)} />
      </>
    ),
  }),
  helper.display({
    id: "status",
    header: "Durum",
    cell: ({ row: { original: c } }) => (
      <div className="flex flex-wrap gap-1">
        <Badge tone={collectionStatusTone(c.status)}>{collectionStatusLabel(c.status)}</Badge>
        {c.has_pending_change && <Badge tone="warn">Bekleyen değişiklik</Badge>}
      </div>
    ),
  }),
  helper.display({
    id: "products",
    header: "Ürün",
    cell: ({ row: { original: c } }) => c.product_count,
  }),
  helper.display({
    id: "published",
    header: "Yayın tarihi",
    cell: ({ row: { original: c } }) => (c.published_at ? formatDate(c.published_at) : "—"),
  }),
  helper.display({
    id: "actions",
    header: "",
    cell: ({ row: { original: c } }) => (
      <div className="flex justify-end">
        <CollectionRowMenu owner={owner} userId={userId} row={c} />
      </div>
    ),
  }),
];

export function CollectionsScreen({
  me,
  search,
  onSearchChange,
}: {
  me: Me;
  search: CollectionSearch;
  onSearchChange: (patch: Partial<CollectionSearch>) => void;
}) {
  const { data } = useSuspenseQuery(collectionsQuery(search.status));
  const [creating, setCreating] = useState(false);
  const owner = can(me, "manage_collections");
  const columns = useMemo(() => columnsFor(owner, me.id), [owner, me.id]);
  const selection = useRowSelection(search);
  const runBatch = useCollectionBatch();
  const qc = useQueryClient();
  const batch = useContentBatch({
    rows: data,
    rowId,
    movesOf: (c) => rowMoves(movesOf(c, owner, me.id)).map((m) => m.action),
    owner,
    noun: "koleksiyon",
    selection,
    run: (action, rows) => runBatch({ action, ids: rows.map((c) => c.id) }),
    listKey: search,
    notesAfterPublish: (ids) =>
      publishNotes(
        ids,
        (id) => qc.fetchQuery({ ...collectionQuery(Number(id)), staleTime: 0, retry: false }),
        "Ürünler",
        publishWarnings,
      ),
  });
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Koleksiyonlar</h1>
        <div className="flex items-center gap-2">
          <Select
            aria-label="Duruma göre filtrele"
            className="w-48"
            value={search.status ?? ""}
            onChange={(e) =>
              onSearchChange({
                status: (e.target.value || undefined) as CollectionSearch["status"],
              })
            }
          >
            <option value="">Tüm durumlar</option>
            {COLLECTION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {collectionStatusLabel(s)}
              </option>
            ))}
          </Select>
          <Button size="sm" onClick={() => setCreating(true)}>
            Yeni koleksiyon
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
          getRowLabel={(c) => c.name}
          emptyMessage="Koleksiyon yok."
        />
      </RowNotesContext>
      {batch.dialog}
      <Dialog open={creating} onClose={() => setCreating(false)} title="Yeni koleksiyon">
        {creating && <CreateForm onClose={() => setCreating(false)} />}
      </Dialog>
    </div>
  );
}

/** The editor's status moves, on the list row. */
function CollectionRowMenu({
  owner,
  userId,
  row,
}: {
  owner: boolean;
  userId: number;
  row: CollectionRow;
}) {
  const { move } = useCollectionActions(row.id);
  const navigate = useNavigate();
  const edit = () =>
    navigate({
      to: "/admin/collections/$collectionId",
      params: { collectionId: String(row.id) },
    });
  const [publishing, setPublishing] = useState(false);
  // The empty-Collection warning needs the Products, which the list does not carry.
  const detail = useQuery({
    ...collectionQuery(row.id),
    enabled: publishing,
    staleTime: 0,
    refetchInterval: false,
    retry: false,
  });
  const moves = movesOf(row, owner, userId);
  const check = publishCheck(publishing, detail, "Ürünler", publishWarnings);
  return (
    <StatusRowMenu
      name={row.name}
      before={[{ label: "Düzenle", onSelect: () => void edit() }]}
      moves={rowMoves(moves)}
      run={(action) => move({ action })}
      {...check}
      onConfirming={(action) => setPublishing(action === "publish")}
    />
  );
}

/** A name is all a draft needs; the rest is set on its own page. */
function CreateForm({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const create = useMutation({
    mutationFn: async () =>
      (
        await adminApi.POST("/api/admin/collections", {
          body: { name: name.trim(), description: "", product_ids: [] },
        })
      ).data,
    onSuccess: async (created) => {
      await qc.invalidateQueries({ queryKey: collectionKeys.all });
      onClose();
      if (created)
        await navigate({
          to: "/admin/collections/$collectionId",
          params: { collectionId: String(created.id) },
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
        <label htmlFor="collection-name" className="block font-medium">
          Ad
        </label>
        <Input
          id="collection-name"
          value={name}
          maxLength={200}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Vazgeç
        </Button>
        <Button type="submit" size="sm" disabled={create.isPending || name.trim() === ""}>
          Oluştur
        </Button>
      </div>
    </form>
  );
}
