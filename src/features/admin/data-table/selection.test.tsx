// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useRowSelection } from "./selection";

const start = { page: 1, size: 25, status: undefined as string | undefined };

const setup = () =>
  renderHook((search: typeof start) => useRowSelection(search), { initialProps: start });

describe("useRowSelection", () => {
  it("keeps the ticked rows while the list stays the same", () => {
    const { result, rerender } = setup();
    act(() => result.current.select(["1", "2"]));
    rerender({ ...start });
    expect([...result.current.selected]).toEqual(["1", "2"]);
  });

  it.each([
    ["page", { ...start, page: 2 }],
    ["filter", { ...start, status: "new" }],
  ])("clears on a %s change, and does not come back", (_, next) => {
    const { result, rerender } = setup();
    act(() => result.current.select(["1"], { "1": "Olmadı." }));
    rerender(next);
    expect(result.current.selected.size).toBe(0);
    expect(result.current.failures).toEqual({});
    rerender(start);
    expect(result.current.selected.size).toBe(0);
  });

  it("drops the reason of a row that is unticked", () => {
    const { result } = setup();
    act(() => result.current.select(["1", "2"], { "1": "Olmadı.", "2": "Bu da." }));
    act(() => result.current.select(["2"]));
    expect(result.current.failures).toEqual({ "2": "Bu da." });
  });
});
