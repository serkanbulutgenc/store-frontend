import { type TableOptions, useTable } from "@tanstack/react-table";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { type Column, clientTableOptions, type features, serverTableOptions } from "./data-table";
import type { ListSearch } from "./search";

type Row = { id: number; name: string };
const columns: Column<Row>[] = [{ accessorKey: "name", header: "Ad" }];

const rows = (n: number): Row[] =>
  Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `r${i + 1}` }));

type TableInstance = ReturnType<typeof useTable<typeof features, Row>>;

function Probe({
  options,
  out,
}: {
  options: TableOptions<typeof features, Row>;
  out: { table?: TableInstance };
}) {
  out.table = useTable(options);
  return null;
}

/** Build the table once in a render pass and hand back the instance. */
function build(search: ListSearch, total: number, onSearchChange = vi.fn()) {
  const out: { table?: TableInstance } = {};
  const options = serverTableOptions<Row>({
    data: [{ id: 1, name: "a" }],
    columns,
    total,
    search,
    onSearchChange,
  });
  renderToString(<Probe options={options} out={out} />);
  return { table: out.table as TableInstance, onSearchChange };
}

describe("serverTableOptions (Table v9 manual mode)", () => {
  it("derives paging and sorting state from the URL search, not from the data", () => {
    const { table } = build({ page: 3, size: 10, ordering: "-name" }, 95);
    expect(table.state.pagination).toEqual({ pageIndex: 2, pageSize: 10 });
    expect(table.state.sorting).toEqual([{ id: "name", desc: true }]);
    expect(table.getPageCount()).toBe(10);
    // Only the one row the server returned is in the model: no client-side slicing.
    expect(table.getRowModel().rows).toHaveLength(1);
  });

  it("turns next page into a search patch", () => {
    const { table, onSearchChange } = build({ page: 1, size: 25 }, 100);
    table.nextPage();
    expect(onSearchChange).toHaveBeenCalledWith({ page: 2, size: 25 });
  });

  it("resets to page 1 on a size change", () => {
    const { table, onSearchChange } = build({ page: 4, size: 25 }, 500);
    table.setPageSize(50);
    expect(onSearchChange).toHaveBeenCalledWith({ page: 1, size: 50 });
  });

  it("turns a sort click into ordering and resets the page", () => {
    const { table, onSearchChange } = build({ page: 4, size: 25 }, 500);
    table.setSorting([{ id: "name", desc: true }]);
    expect(onSearchChange).toHaveBeenCalledWith({ ordering: "-name", page: 1 });
  });

  it("shows every row the server sent, even past the page size", () => {
    const out: { table?: TableInstance } = {};
    const options = serverTableOptions<Row>({
      data: rows(15),
      columns,
      total: 40,
      search: { page: 2, size: 10 },
      onSearchChange: vi.fn(),
    });
    renderToString(<Probe options={options} out={out} />);
    expect(out.table?.getRowModel().rows).toHaveLength(15);
  });
});

/** Client mode over `count` rows. */
function buildClient(count: number, page: number, onSearchChange = vi.fn()) {
  const out: { table?: TableInstance } = {};
  const options = clientTableOptions<Row>({
    data: rows(count),
    columns,
    search: { page, size: 10 },
    onSearchChange,
  });
  renderToString(<Probe options={options} out={out} />);
  const table = out.table as TableInstance;
  const names = table.getRowModel().rows.map((r) => r.original.name);
  return { table, names, onSearchChange };
}

describe("clientTableOptions (the API returns the list whole)", () => {
  it("slices the rows of the page in the URL out of the whole list", () => {
    const { table, names } = buildClient(25, 3);
    expect(names).toEqual(["r21", "r22", "r23", "r24", "r25"]);
    expect(table.getPageCount()).toBe(3);
    expect(table.getRowCount()).toBe(25);
  });
});

describe("clientTableOptions paging controls", () => {
  it("turns next page and a size change into search patches, as server mode does", () => {
    const next = buildClient(100, 2);
    next.table.nextPage();
    expect(next.onSearchChange).toHaveBeenCalledWith({ page: 3, size: 10 });
    const size = buildClient(100, 4);
    size.table.setPageSize(25);
    expect(size.onSearchChange).toHaveBeenCalledWith({ page: 1, size: 25 });
  });
});

describe("clientTableOptions page clamp", () => {
  it("shows the last page when the list no longer reaches the page in the URL", () => {
    // Page 3 held row 21 alone, and it was deleted.
    const { table, names } = buildClient(20, 3);
    expect(table.state.pagination.pageIndex).toBe(1);
    expect(names).toHaveLength(10);
    expect(names[0]).toBe("r11");
  });

  it("stays on page 1 for an empty list", () => {
    expect(buildClient(0, 3).table.state.pagination.pageIndex).toBe(0);
  });
});

describe("clientTableOptions sorting", () => {
  it("is off: the list keeps the order the API sent", () => {
    const { table } = buildClient(3, 1);
    expect(table.getAllColumns()[0]?.getCanSort()).toBe(false);
  });
});
