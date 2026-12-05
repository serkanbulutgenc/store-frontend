import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { type Confirmation, ConfirmDialog } from "../../components/confirm-dialog";
import { reportBatch } from "../../components/report-batch";
import type { PageSearch } from "../../data-table/search";
import { type RowSelection, useRowSelection } from "../../data-table/selection";

type Result = {
  id: number;
  outcome: "ok" | "skipped" | "failed";
  message?: string | null;
};

/** One action of a reference list's batch bar (ADR 0015). */
export type BatchMove<Row> = {
  label: string;
  /** Which ticked rows it changes; all of them when not given. */
  fits?: (row: Row) => boolean;
  question: (count: number) => string;
  /** What happened to those that changed, e.g. "silindi". */
  done: string;
  run: (ids: number[]) => Promise<Result[]>;
};

/** The tick boxes and batch bar of a reference list; none when there is no move to offer. */
export function useReferenceBatch<Row extends { id: number }>({
  search,
  rows,
  noun,
  moves,
}: {
  search: PageSearch;
  rows: Row[];
  noun: string;
  moves: BatchMove<Row>[];
}): { selection?: RowSelection; batchBar?: ReactNode } {
  const selection = useRowSelection(search);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  if (moves.length === 0) return {};
  const chosen = rows.filter((r) => selection.selected.has(String(r.id)));

  const confirmBatch = (move: BatchMove<Row>, ids: number[]) =>
    setConfirmation({
      title: move.label,
      message: move.question(ids.length),
      run: async () => {
        const results = await move.run(ids);
        reportBatch(results, {
          selection,
          rowId: (r) => String(r.id),
          noun,
          done: move.done,
        });
      },
    });

  return {
    selection,
    batchBar: (
      <>
        {chosen.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-card p-2">
            <span>
              {chosen.length} {noun} seçili
            </span>
            {moves.map((move) => {
              const ids = chosen.filter((r) => move.fits?.(r) ?? true).map((r) => r.id);
              return (
                <Button
                  key={move.label}
                  size="sm"
                  variant="outline"
                  disabled={ids.length === 0}
                  onClick={() => confirmBatch(move, ids)}
                >
                  {move.label} ({move.fits ? `${ids.length}/${chosen.length}` : ids.length})
                </Button>
              );
            })}
            <Button size="sm" variant="outline" onClick={() => selection.select([], {})}>
              Seçimi temizle
            </Button>
          </div>
        )}
        <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
      </>
    ),
  };
}
