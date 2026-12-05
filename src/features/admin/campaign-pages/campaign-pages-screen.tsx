import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { can, type Me } from "@/lib/api/me";
import { formatDate } from "@/lib/format";
import { useContentBatch } from "../components/content-batch";
import { rowMoves, StatusRowMenu } from "../components/status-row-menu";
import { type Column, columnHelper, DataTable } from "../data-table/data-table";
import type { PageSearch as Paging } from "../data-table/search";
import { useRowSelection } from "../data-table/selection";
import { type PageRow, pagesQuery, usePageActions, usePageBatch } from "./queries";
import { availableActions, PAGE_STATUSES, pageStatusLabel, pageStatusTone } from "./rules";
import type { PageSearch } from "./search";

const range = (start: string | null, end: string | null) =>
  start || end ? `${start ? formatDate(start) : "…"} – ${end ? formatDate(end) : "…"}` : "—";

const helper = columnHelper<PageRow>();
const rowId = (p: PageRow) => String(p.id);

const movesOf = (p: PageRow, owner: boolean, userId: number) =>
  availableActions(
    { status: p.status as never, hasPendingChange: p.has_pending_change },
    { owner, submitter: p.submitted_by?.id === userId },
  );

/** A cell function is a component to the table: build these once, or an open menu or dialog
 * is thrown away on the next render. */
const columnsFor = (owner: boolean, userId: number): Column<PageRow>[] => [
  helper.display({
    id: "title",
    header: "Başlık",
    cell: ({ row: { original: p } }) => (
      <>
        <Link
          to="/admin/campaign-pages/$pageId"
          params={{ pageId: String(p.id) }}
          className="font-medium underline-offset-2 hover:underline"
        >
          {p.title}
        </Link>
        <span className="block font-mono text-xs text-muted-foreground">/kampanyalar/{p.slug}</span>
      </>
    ),
  }),
  helper.display({
    id: "status",
    header: "Durum",
    cell: ({ row: { original: p } }) => (
      <div className="flex flex-wrap gap-1">
        <Badge tone={pageStatusTone(p.status)}>{pageStatusLabel(p.status)}</Badge>
        {p.has_pending_change && <Badge tone="warn">Bekleyen değişiklik</Badge>}
      </div>
    ),
  }),
  helper.display({
    id: "dates",
    header: "Tarihler",
    cell: ({ row: { original: p } }) => range(p.starts_at, p.ends_at),
  }),
  helper.display({
    id: "campaign",
    header: "Kampanya",
    cell: ({ row: { original: p } }) => p.campaign?.name ?? "—",
  }),
  helper.display({
    id: "actions",
    header: "",
    cell: ({ row: { original: p } }) => (
      <div className="flex justify-end">
        <PageRowMenu owner={owner} userId={userId} row={p} />
      </div>
    ),
  }),
];

/** The Campaign pages tab of the Kampanyalar screen. */
export function CampaignPagesTab({
  me,
  status,
  onStatusChange,
  search,
  onSearchChange,
}: {
  me: Me;
  status: PageSearch["status"];
  onStatusChange: (status: PageSearch["status"]) => void;
  /** This tab's page and size; the screen keeps them apart from the other tabs'. */
  search: Paging;
  onSearchChange: (patch: Partial<Paging>) => void;
}) {
  const { data } = useSuspenseQuery(pagesQuery(status));
  const owner = can(me, "manage_campaign_pages");
  const columns = useMemo(() => columnsFor(owner, me.id), [owner, me.id]);
  // The URL keys of this tab alone; the screen's other search keys leave the ticks.
  const selection = useRowSelection({ ppage: search.page, psize: search.size, pstatus: status });
  const runBatch = usePageBatch();
  const batch = useContentBatch({
    rows: data,
    rowId,
    movesOf: (p) => rowMoves(movesOf(p, owner, me.id)).map((m) => m.action),
    owner,
    noun: "kampanya sayfası",
    selection,
    run: (action, rows) => runBatch({ action, ids: rows.map((p) => p.id) }),
  });
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-end gap-2">
        <div className="flex items-center gap-2">
          <Select
            aria-label="Duruma göre filtrele"
            className="w-48"
            value={status ?? ""}
            onChange={(e) => onStatusChange((e.target.value || undefined) as PageSearch["status"])}
          >
            <option value="">Tüm durumlar</option>
            {PAGE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {pageStatusLabel(s)}
              </option>
            ))}
          </Select>
          <Button size="sm" asChild>
            <Link to="/admin/campaign-pages/new">Yeni kampanya sayfası</Link>
          </Button>
        </div>
      </div>
      <DataTable
        paging="client"
        data={data}
        columns={columns}
        search={search}
        onSearchChange={onSearchChange}
        getRowId={rowId}
        selection={selection}
        batchBar={batch.batchBar}
        getRowLabel={(p) => p.title}
        emptyMessage="Kampanya sayfası yok."
      />
      {batch.dialog}
    </div>
  );
}

/** The editor's status moves, on the list row. */
function PageRowMenu({ owner, userId, row }: { owner: boolean; userId: number; row: PageRow }) {
  const { move } = usePageActions(row.id);
  const navigate = useNavigate();
  const edit = () =>
    navigate({ to: "/admin/campaign-pages/$pageId", params: { pageId: String(row.id) } });
  const moves = movesOf(row, owner, userId);
  return (
    <StatusRowMenu
      name={row.title}
      before={[{ label: "Düzenle", onSelect: () => void edit() }]}
      moves={rowMoves(moves)}
      run={(action) => move({ action })}
    />
  );
}
