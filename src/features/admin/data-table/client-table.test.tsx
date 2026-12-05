// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type Column, columnHelper, DataTable, type DataTableProps } from "./data-table";
import { mergeListSearch, type PageSearch } from "./search";
import { useRowSelection } from "./selection";

type Row = { id: number; name: string };
const columns: Column<Row>[] = [columnHelper<Row>().accessor("name", { header: "Ad" })];
const rows = (n: number): Row[] =>
  Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `r${i + 1}` }));
/** The names on screen, in order. */
const shown = () => screen.queryAllByRole("cell", { name: /^r\d+$/ }).map((c) => c.textContent);

afterEach(cleanup);

describe("DataTable client paging", () => {
  it("pages the whole list, counts all of it and has no search box", () => {
    render(
      <DataTable
        paging="client"
        data={rows(12)}
        columns={columns}
        search={{ page: 2, size: 10 }}
        onSearchChange={() => {}}
      />,
    );
    expect(shown()).toEqual(["r11", "r12"]);
    expect(screen.getByText("12 kayıt")).toBeTruthy();
    expect(screen.getByText("2 / 2")).toBeTruthy();
    expect(screen.queryByRole("searchbox")).toBeNull();
  });
});

describe("DataTable client paging, when the list changes", () => {
  it("stays on its page when the list is fetched again", async () => {
    const onSearchChange = vi.fn();
    const table = (data: Row[]) => (
      <DataTable
        paging="client"
        data={data}
        columns={columns}
        search={{ page: 2, size: 10 }}
        onSearchChange={onSearchChange}
      />
    );
    const { rerender } = render(table(rows(12)));
    // The table queues its automatic page reset, so let the queue run each time.
    await new Promise((r) => setTimeout(r));
    rerender(table(rows(13)));
    await new Promise((r) => setTimeout(r));
    expect(onSearchChange).not.toHaveBeenCalled();
    expect(shown()).toEqual(["r11", "r12", "r13"]);
  });
});

describe("DataTable client paging, when the list shrinks", () => {
  it("steps the URL back to the last page, so it does not jump again later", () => {
    const onSearchChange = vi.fn();
    render(
      <DataTable
        paging="client"
        data={rows(20)}
        columns={columns}
        search={{ page: 3, size: 10 }}
        onSearchChange={onSearchChange}
      />,
    );
    expect(shown()[0]).toBe("r11");
    expect(onSearchChange).toHaveBeenCalledExactlyOnceWith({ page: 2 });
  });
});

/** A screen in small: URL search, ticked rows and a status filter, wired as the lists are. */
function Screen({ data, ...extra }: { data: Row[] } & Partial<DataTableProps<Row>>) {
  const [search, setSearch] = useState<PageSearch & { status?: string }>({ page: 1, size: 10 });
  const selection = useRowSelection(search);
  const onSearchChange = (patch: Partial<typeof search>) =>
    setSearch((s) => mergeListSearch(s, patch));
  return (
    <DataTable
      {...(extra as object)}
      paging="client"
      data={data}
      columns={columns}
      search={search}
      onSearchChange={onSearchChange}
      selection={selection}
      getRowId={(r) => String(r.id)}
      getRowLabel={(r) => r.name}
      toolbar={
        <button type="button" onClick={() => onSearchChange({ status: "draft" })}>
          Taslaklar
        </button>
      }
      batchBar={
        <>
          <p>{selection.selected.size} seçili</p>
          <button type="button" onClick={() => selection.select(["11"], { "11": "Silinemedi." })}>
            Toplu işlem
          </button>
        </>
      }
    />
  );
}

const click = (user: ReturnType<typeof userEvent.setup>, name: string) =>
  user.click(screen.getByRole("button", { name }));
const box = (name: string) => screen.getByRole("checkbox", { name }) as HTMLInputElement;

describe("DataTable client paging with a screen around it", () => {
  it("selects only the page with select-all, and clears it on a page change", async () => {
    const user = userEvent.setup();
    render(<Screen data={rows(12)} />);
    await user.click(box("Sayfadaki tümünü seç"));
    expect(screen.getByText("10 seçili")).toBeTruthy();
    await click(user, "Sonraki");
    expect(shown()).toEqual(["r11", "r12"]);
    expect(screen.getByText("0 seçili")).toBeTruthy();
    expect(box("Sayfadaki tümünü seç").checked).toBe(false);
    await click(user, "Önceki");
    expect(screen.getByText("0 seçili")).toBeTruthy();
  });

  it("goes back to page 1 when a filter changes the list", async () => {
    const user = userEvent.setup();
    render(<Screen data={rows(25)} />);
    await click(user, "Sonraki");
    expect(screen.getByText("2 / 3")).toBeTruthy();
    await click(user, "Taslaklar");
    expect(screen.getByText("1 / 3")).toBeTruthy();
    expect(shown()[0]).toBe("r1");
  });

  it("shows the row menu and a failed row's reason on a later page", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <Screen
        data={rows(12)}
        rowActions={(r) => [{ label: "Sil", onSelect: () => onSelect(r.id) }]}
      />,
    );
    await click(user, "Sonraki");
    await click(user, "Toplu işlem");
    expect(box("r11 seç").checked).toBe(true);
    expect(screen.getByRole("cell", { name: "Silinemedi." })).toBeTruthy();
    await click(user, "r12 işlemleri");
    await user.click(screen.getByRole("menuitem", { name: "Sil" }));
    expect(onSelect).toHaveBeenCalledWith(12);
  });
});

describe("DataTable client paging, ticks", () => {
  it("drops a tick that the refetched list moved off the page", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Screen data={rows(12)} />);
    await user.click(box("r1 seç"));
    await user.click(box("r10 seç"));
    // A new row arrives at the top and pushes r10 to page 2.
    rerender(<Screen data={[{ id: 99, name: "r99" }, ...rows(12)]} />);
    expect(screen.getByText("1 seçili")).toBeTruthy();
    expect(box("r1 seç").checked).toBe(true);
  });
});

describe("DataTable client paging, select-all", () => {
  it("hands over the ids of this page only (a batch is at most one page)", async () => {
    const user = userEvent.setup();
    const select = vi.fn();
    render(
      <DataTable
        paging="client"
        data={rows(12)}
        columns={columns}
        search={{ page: 2, size: 10 }}
        onSearchChange={() => {}}
        selection={{ selected: new Set(), failures: {}, select }}
        getRowId={(r) => String(r.id)}
      />,
    );
    await user.click(screen.getByRole("checkbox", { name: "Sayfadaki tümünü seç" }));
    expect(select).toHaveBeenCalledExactlyOnceWith(["11", "12"]);
  });
});

describe("DataTable server paging", () => {
  it("counts the server's total, not the rows it was handed", () => {
    render(
      <DataTable
        data={rows(1)}
        columns={columns}
        total={95}
        search={{ page: 1, size: 10 }}
        onSearchChange={() => {}}
      />,
    );
    expect(screen.getByText("95 kayıt")).toBeTruthy();
  });
});
