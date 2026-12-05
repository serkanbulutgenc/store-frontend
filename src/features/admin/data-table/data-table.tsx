import {
  type ColumnDef,
  createColumnHelper,
  createPaginatedRowModel,
  type RowData,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  type TableOptions,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, Ellipsis } from "lucide-react";
import { Fragment, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  type ListSearch,
  orderingToSorting,
  PAGE_SIZES,
  type PageSearch,
  paginationToSearch,
  sortingToOrdering,
} from "./search";
import type { RowSelection } from "./selection";

export const features = tableFeatures({
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  // Slices rows in client mode only: `manualPagination` skips it in server mode.
  paginatedRowModel: createPaginatedRowModel(),
});
export const columnHelper = <T extends RowData>() => createColumnHelper<typeof features, T>();
// A table mixes columns with different cell value types, so the value type is `any` here.
// biome-ignore lint/suspicious/noExplicitAny: heterogeneous column values
export type Column<T extends RowData> = ColumnDef<typeof features, T, any>;

type Pagination = { pageIndex: number; pageSize: number };

/** Both modes turn a paging change into the same search patch. */
function pagingHandler(pagination: Pagination, onSearchChange: (patch: PageSearch) => void) {
  return (updater: Pagination | ((old: Pagination) => Pagination)) => {
    const next = typeof updater === "function" ? updater(pagination) : updater;
    // A size change goes back to page 1; otherwise the page may no longer exist.
    onSearchChange(
      next.pageSize !== pagination.pageSize
        ? { page: 1, size: next.pageSize as ListSearch["size"] }
        : (paginationToSearch(next) as PageSearch),
    );
  };
}

/** Both modes keep the ticked rows in `selection`. */
function selectionOptions(selection: RowSelection | undefined) {
  const rowSelection: Record<string, true> = Object.fromEntries(
    [...(selection?.selected ?? [])].map((id) => [id, true as const]),
  );
  return {
    rowSelection,
    onRowSelectionChange: (
      updater:
        | Record<string, boolean>
        | ((old: Record<string, boolean>) => Record<string, boolean>),
    ) => {
      const next = typeof updater === "function" ? updater(rowSelection) : updater;
      selection?.select(Object.keys(next).filter((id) => next[id]));
    },
  };
}

/**
 * Table v9 in manual (server-side) mode. The URL search params are the only source of
 * truth: state is derived from `search`, and every change goes through `onSearchChange`,
 * which the route turns into a navigation. Exported separately so it can be tested
 * without a DOM.
 */
export function serverTableOptions<T extends RowData>(args: {
  data: T[];
  columns: Column<T>[];
  total: number;
  search: ListSearch;
  onSearchChange: (patch: Partial<ListSearch>) => void;
  selection?: RowSelection;
  getRowId?: (row: T) => string;
}): TableOptions<typeof features, T> {
  const { search, onSearchChange } = args;
  const { rowSelection, onRowSelectionChange } = selectionOptions(args.selection);
  const pagination = { pageIndex: search.page - 1, pageSize: search.size };
  const sorting = orderingToSorting(search.ordering);
  return {
    features,
    data: args.data,
    columns: args.columns,
    rowCount: args.total,
    manualPagination: true,
    manualSorting: true,
    enableSortingRemoval: true,
    state: { pagination, sorting, rowSelection },
    getRowId: args.getRowId,
    onRowSelectionChange,
    onPaginationChange: pagingHandler(pagination, onSearchChange),
    onSortingChange: (updater) => {
      const next = typeof updater === "function" ? updater(sorting) : updater;
      onSearchChange({ ordering: sortingToOrdering(next), page: 1 });
    },
  } as TableOptions<typeof features, T>;
}

/**
 * Table v9 paging in the browser, for the lists whose endpoint returns everything. The page
 * and size still live in the URL search, as on the server-paged lists.
 */
export function clientTableOptions<T extends RowData>(args: {
  data: T[];
  columns: Column<T>[];
  search: PageSearch;
  onSearchChange: (patch: Partial<PageSearch>) => void;
  selection?: RowSelection;
  getRowId?: (row: T) => string;
}): TableOptions<typeof features, T> {
  const { search, onSearchChange } = args;
  // Rows can be deleted from under the page in the URL: never past the last one.
  const lastIndex = Math.max(Math.ceil(args.data.length / search.size) - 1, 0);
  const pagination = { pageIndex: Math.min(search.page - 1, lastIndex), pageSize: search.size };
  const { rowSelection, onRowSelectionChange } = selectionOptions(args.selection);
  return {
    features,
    data: args.data,
    columns: args.columns,
    // The API's order is the list's order (there is no sorted row model).
    enableSorting: false,
    // Fetching the list again (after a row action) must not send the user back to page 1.
    autoResetPageIndex: false,
    state: { pagination, rowSelection },
    getRowId: args.getRowId,
    onRowSelectionChange,
    onPaginationChange: pagingHandler(pagination, onSearchChange),
  } as TableOptions<typeof features, T>;
}

/** The server pages the list: `data` is one page of `total` rows. The default. */
type ServerPaging = {
  paging?: "server";
  total: number;
  search: ListSearch;
  onSearchChange: (patch: Partial<ListSearch>) => void;
  /** Show the `q` search box. Off for lists whose endpoint has no search. */
  searchable?: boolean;
};

/** The browser pages the list: `data` is all of it. No search box and no sorting. */
type ClientPaging = {
  paging: "client";
  total?: never;
  search: PageSearch;
  onSearchChange: (patch: Partial<PageSearch>) => void;
  searchable?: never;
};

export type DataTableProps<T extends RowData> = (ServerPaging | ClientPaging) & {
  data: T[];
  columns: Column<T>[];
  isFetching?: boolean;
  emptyMessage?: string;
  /** Extra filter controls rendered next to the search box. */
  toolbar?: React.ReactNode;
  /** The panel for the ticked rows, shown above the table. */
  batchBar?: React.ReactNode;
  /** Adds the tick boxes; needs `getRowId`, which also names them. */
  selection?: RowSelection;
  getRowId?: (row: T) => string;
  /** What the row's tick box and menu are named after; the id when not given. */
  getRowLabel?: (row: T) => string;
  /** The row's "⋯" menu; a row with no actions gets none. */
  rowActions?: (row: T) => RowAction[];
};

export type RowAction = { label: string; onSelect: () => void };

export function DataTable<T extends RowData>({
  isFetching,
  emptyMessage = "Kayıt bulunamadı.",
  toolbar,
  batchBar,
  ...args
}: DataTableProps<T>) {
  const { selection, getRowId, getRowLabel, rowActions } = args;
  const table = useTable(
    args.paging === "client" ? clientTableOptions(args) : serverTableOptions(args),
  );
  const columnCount = args.columns.length + (selection ? 1 : 0) + (rowActions ? 1 : 0);
  const { pageIndex, pageSize } = table.state.pagination;
  const pageCount = table.getPageCount();
  // Client mode shows the last page when the URL points past it; make the URL say so too.
  const pastTheEnd = args.paging === "client" && args.search.page > pageIndex + 1;
  useEffect(() => {
    if (pastTheEnd) args.onSearchChange({ page: pageIndex + 1 });
  }, [pastTheEnd, pageIndex, args.onSearchChange]);
  // A batch only covers rows the user can see. In client mode `data` holds the other pages
  // too, so a tick that a refetch moved off this one is dropped.
  const onPage = new Set(table.getRowModel().rows.map((row) => row.id));
  const ticked = [...(selection?.selected ?? [])];
  const hidden = args.paging === "client" && ticked.some((id) => !onPage.has(id));
  useEffect(() => {
    if (hidden) selection?.select(ticked.filter((id) => onPage.has(id)));
  });

  /** The count, page size and page buttons, drawn above the table and again below it. */
  const pager = (place: "üstte" | "altta") => (
    <nav
      aria-label={`Sayfalama, ${place}`}
      className="flex items-center justify-between text-muted-foreground"
    >
      <span>{table.getRowCount()} kayıt</span>
      <div className="flex items-center gap-2">
        <select
          aria-label="Sayfa boyutu"
          className="h-8 rounded-md border border-border bg-card px-1"
          value={pageSize}
          onChange={(e) => table.setPageSize(Number(e.target.value))}
        >
          {PAGE_SIZES.map((n) => (
            <option key={n} value={n}>
              {n} / sayfa
            </option>
          ))}
        </select>
        <Button
          variant="outline"
          size="sm"
          disabled={!table.getCanPreviousPage()}
          onClick={() => table.previousPage()}
        >
          Önceki
        </Button>
        <span>
          {pageIndex + 1} / {Math.max(pageCount, 1)}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={!table.getCanNextPage()}
          onClick={() => table.nextPage()}
        >
          Sonraki
        </Button>
      </div>
    </nav>
  );

  return (
    <div className="space-y-2" aria-busy={isFetching}>
      <div className="flex items-center gap-2">
        {args.paging !== "client" && args.searchable !== false && (
          <Input
            key={args.search.q ?? ""}
            type="search"
            placeholder="Ara…"
            aria-label="Ara"
            className="max-w-64"
            defaultValue={args.search.q ?? ""}
            onKeyDown={(e) => {
              if (e.key === "Enter")
                args.onSearchChange({ q: e.currentTarget.value || undefined, page: 1 });
            }}
          />
        )}
        {toolbar}
      </div>
      {batchBar}
      {pager("üstte")}
      <div className="rounded-md border border-border bg-card">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id} className="hover:bg-transparent">
                {selection && (
                  <TableHead className="w-8">
                    <input
                      type="checkbox"
                      aria-label="Sayfadaki tümünü seç"
                      checked={table.getIsAllPageRowsSelected()}
                      onChange={(e) => table.toggleAllPageRowsSelected(e.target.checked)}
                    />
                  </TableHead>
                )}
                {group.headers.map((header) => {
                  const sorted = header.column.getIsSorted();
                  return (
                    <TableHead
                      key={header.id}
                      aria-sort={
                        sorted ? (sorted === "desc" ? "descending" : "ascending") : undefined
                      }
                    >
                      {header.column.getCanSort() ? (
                        <button
                          type="button"
                          className="inline-flex items-center gap-1"
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          <table.FlexRender header={header} />
                          {sorted === "asc" && <ArrowUp className="size-3" />}
                          {sorted === "desc" && <ArrowDown className="size-3" />}
                        </button>
                      ) : (
                        <table.FlexRender header={header} />
                      )}
                    </TableHead>
                  );
                })}
                {rowActions && <TableHead className="w-10" aria-label="İşlemler" />}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columnCount} className="text-center text-muted-foreground">
                  {emptyMessage}
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => {
                const id = getRowId?.(row.original) ?? row.id;
                const failure = selection?.failures[id];
                const name = getRowLabel?.(row.original) ?? id;
                const actions = rowActions?.(row.original) ?? [];
                return (
                  <Fragment key={row.id}>
                    <TableRow>
                      {selection && (
                        <TableCell>
                          <input
                            type="checkbox"
                            aria-label={`${name} seç`}
                            checked={row.getIsSelected()}
                            onChange={(e) => row.toggleSelected(e.target.checked)}
                          />
                        </TableCell>
                      )}
                      {row.getAllCells().map((cell) => (
                        <TableCell key={cell.id}>
                          <table.FlexRender cell={cell} />
                        </TableCell>
                      ))}
                      {rowActions && (
                        <TableCell className="text-right">
                          {actions.length > 0 && <RowMenu name={name} actions={actions} />}
                        </TableCell>
                      )}
                    </TableRow>
                    {failure && (
                      <TableRow className="hover:bg-transparent">
                        <TableCell colSpan={columnCount} className="pt-0 text-red-700">
                          {failure}
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
      {pager("altta")}
    </div>
  );
}

export function RowMenu({ name, actions }: { name: string; actions: RowAction[] }) {
  return (
    // Not modal: an item often opens a dialog, which takes the focus itself.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`${name} işlemleri`}>
          <Ellipsis className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      {/* Drawn on <body>, so it needs the Dashboard's colours of its own. */}
      <DropdownMenuContent align="end" data-theme="admin">
        {actions.map((a) => (
          <DropdownMenuItem key={a.label} onSelect={a.onSelect}>
            {a.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
