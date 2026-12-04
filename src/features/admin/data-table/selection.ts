import { useState } from "react";

/** Why a batch could not change a row, by row id. */
export type RowFailures = Record<string, string>;

const NONE: RowFailures = {};

/**
 * The ticked rows of the current page. Anything that changes the list (page, size, sort,
 * filter) clears them: a batch only ever covers rows the user can see.
 */
export function useRowSelection(search: object) {
  const key = JSON.stringify(search);
  const empty = () => ({ key, selected: new Set<string>() as ReadonlySet<string>, failures: NONE });
  const [state, setState] = useState(empty);
  // Reset during render, so the old ticks are never painted against the new rows.
  if (state.key !== key) setState(empty());
  const current = state.key === key ? state : empty();

  return {
    selected: current.selected,
    failures: current.failures,
    /** Replace the ticked rows; `failures` are shown under them, and go with their tick. */
    select: (ids: Iterable<string>, failures?: RowFailures) =>
      setState((prev) => {
        const selected = new Set(ids);
        const kept = Object.entries(failures ?? prev.failures).filter(([id]) => selected.has(id));
        return { key: prev.key, selected, failures: Object.fromEntries(kept) };
      }),
  };
}

export type RowSelection = ReturnType<typeof useRowSelection>;
