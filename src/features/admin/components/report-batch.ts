import { toast } from "sonner";
import type { RowSelection } from "../data-table/selection";

type Result = { outcome: "ok" | "skipped" | "failed"; message?: string | null };

/** Tell the user how a batch went. What failed stays ticked, each with its reason. */
export function reportBatch<R extends Result>(
  results: R[],
  {
    selection,
    rowId,
    noun,
    done,
  }: {
    selection: RowSelection;
    rowId: (result: R) => string;
    /** What one item is called, e.g. "sipariş". */
    noun: string;
    /** What happened to those that changed, e.g. "kargolandı". */
    done: string;
  },
) {
  const failed = results.filter((r) => r.outcome === "failed");
  const skipped = results.filter((r) => r.outcome === "skipped").length;
  selection.select(
    failed.map(rowId),
    Object.fromEntries(failed.map((r) => [rowId(r), r.message ?? "İşlem yapılamadı."])),
  );
  const message = [
    `${results.length - failed.length - skipped} ${noun} ${done}.`,
    skipped && `${skipped} ${noun} zaten bu durumdaydı.`,
    failed.length && `${failed.length} ${noun} başarısız.`,
  ]
    .filter(Boolean)
    .join(" ");
  if (failed.length) toast.error(message);
  else toast.success(message);
}
