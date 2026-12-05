// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { type Column, columnHelper, DataTable } from "./data-table";

type Row = { name: string };
const columns: Column<Row>[] = [columnHelper<Row>().accessor("name", { header: "Ad" })];

afterEach(cleanup);

describe("DataTable batch panel", () => {
  it("sits above the table", () => {
    render(
      <DataTable
        data={[{ name: "A" }]}
        columns={columns}
        total={1}
        search={{ page: 1, size: 10 }}
        onSearchChange={() => {}}
        batchBar={<p>1 seçili</p>}
      />,
    );
    const order = screen.getByText("1 seçili").compareDocumentPosition(screen.getByRole("table"));
    expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
