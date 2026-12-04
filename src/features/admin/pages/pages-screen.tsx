import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { can, type Me } from "@/lib/api/me";
import { formatDate } from "@/lib/format";
import { useContentBatch } from "../components/content-batch";
import { type MoveSpec, type RowMove, StatusRowMenu } from "../components/status-row-menu";
import { type Column, columnHelper, DataTable } from "../data-table/data-table";
import type { PageSearch } from "../data-table/search";
import { useRowSelection } from "../data-table/selection";
import {
  type PageRow,
  pagesAdminQuery,
  usePageBatch,
  usePublishPage,
  useSubmitPage,
  useUnpublishPage,
  useWithdrawPage,
} from "./queries";
import {
  availableActions,
  canPublish,
  canUnpublish,
  pagePath,
  statusLabel,
  statusTone,
} from "./rules";

const helper = columnHelper<PageRow>();
const rowId = (p: PageRow) => p.page;

/** The moves a row offers. The list does not say who sent a waiting page; the API refuses a
 * withdraw by anyone else. */
function movesOf(row: PageRow, owner: boolean): RowMove[] {
  const moves: RowMove[] = availableActions(row, { owner }).map((m) => m.action);
  if (owner && canPublish(row)) moves.push("publish");
  // As in the editor: a pending change is decided before the page can be taken down.
  if (owner && canUnpublish(row) && !row.has_pending_change) moves.push("unpublish");
  return moves;
}

/** A cell function is a component to the table: build these once, or an open menu or dialog
 * is thrown away on the next render. */
const columnsFor = (owner: boolean): Column<PageRow>[] => [
  helper.display({
    id: "title",
    header: "Başlık",
    cell: ({ row: { original: p } }) => (
      <>
        <Link
          to="/admin/pages/$page"
          params={{ page: p.page }}
          className="font-medium underline-offset-2 hover:underline"
        >
          {p.title}
        </Link>
        <span className="block font-mono text-xs text-muted-foreground">{pagePath(p.slug)}</span>
      </>
    ),
  }),
  helper.display({
    id: "status",
    header: "Durum",
    cell: ({ row: { original: p } }) => (
      <div className="flex flex-wrap gap-1">
        <Badge tone={statusTone(p.status)}>{statusLabel(p.status)}</Badge>
        {p.has_pending_change && <Badge tone="warn">Bekleyen değişiklik</Badge>}
        {p.is_required && <Badge>Zorunlu</Badge>}
      </div>
    ),
  }),
  helper.display({
    id: "updated",
    header: "Son güncelleme",
    cell: ({ row: { original: p } }) => formatDate(p.updated_at),
  }),
  helper.display({
    id: "actions",
    header: "",
    cell: ({ row: { original: p } }) => (
      <div className="flex justify-end">
        <PageRowMenu owner={owner} row={p} />
      </div>
    ),
  }),
];

/** Every Static page: the Required ones first, then the others by title. */
export function PagesScreen({
  me,
  search,
  onSearchChange,
}: {
  me: Me;
  search: PageSearch;
  onSearchChange: (patch: Partial<PageSearch>) => void;
}) {
  const { data: pages } = useSuspenseQuery(pagesAdminQuery);
  const owner = can(me, "manage_static_pages");
  const columns = useMemo(() => columnsFor(owner), [owner]);
  const selection = useRowSelection(search);
  const runBatch = usePageBatch();
  const batch = useContentBatch({
    rows: pages,
    rowId,
    movesOf: (p) => movesOf(p, owner),
    owner,
    noun: "sayfa",
    selection,
    run: (action, rows) => runBatch({ action, ids: rows.map(rowId) }),
  });
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Sayfalar</h1>
        <Button size="sm" asChild>
          <Link to="/admin/pages/new">Yeni sayfa</Link>
        </Button>
      </div>
      <p className="text-muted-foreground">
        Mağazada sayfa adresinin kendisinde açılır, örneğin /beden-rehberi. “Zorunlu” sayfalar
        siparişteki yasal metinlerdir: her zaman yayındadır, silinemez ve yayından kaldırılamaz.
      </p>
      <DataTable
        paging="client"
        data={pages}
        columns={columns}
        search={search}
        onSearchChange={onSearchChange}
        getRowId={rowId}
        selection={selection}
        batchBar={batch.batchBar}
        getRowLabel={(p) => p.title}
      />
      {batch.dialog}
    </div>
  );
}

const MOVES: Record<RowMove, Omit<MoveSpec, "action">> = {
  submit: { label: "Onaya gönder", success: "Onaya gönderildi." },
  withdraw: { label: "Geri çek", success: "Geri çekildi." },
  publish: { label: "Yayınla", success: "Sayfa yayınlandı." },
  unpublish: { label: "Yayından kaldır", success: "Sayfa yayından kaldırıldı." },
};

/** The editor's status moves, on the list row. */
function PageRowMenu({ owner, row }: { owner: boolean; row: PageRow }) {
  const run = {
    submit: useSubmitPage(row.page),
    withdraw: useWithdrawPage(row.page),
    publish: usePublishPage(row.page),
    unpublish: useUnpublishPage(row.page),
  };
  const navigate = useNavigate();
  const edit = () => navigate({ to: "/admin/pages/$page", params: { page: row.page } });
  const actions = movesOf(row, owner);
  return (
    <StatusRowMenu
      name={row.title}
      before={[{ label: "Düzenle", onSelect: () => void edit() }]}
      moves={actions.map((action) => ({ action, ...MOVES[action] }))}
      run={(action) => run[action].mutateAsync()}
    />
  );
}
