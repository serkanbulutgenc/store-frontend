import { createContext, useContext, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/errors";
import type { RowSelection } from "../data-table/selection";
import { type Confirmation, ConfirmDialog } from "./confirm-dialog";
import { reportBatch } from "./report-batch";
import type { RowMove } from "./status-row-menu";

const MOVES: Record<RowMove, { label: string; question: string; done: string }> = {
  submit: { label: "Onaya gönder", question: "onaya gönderilsin", done: "onaya gönderildi" },
  withdraw: { label: "Geri çek", question: "geri çekilsin", done: "geri çekildi" },
  publish: { label: "Yayınla", question: "yayınlansın", done: "yayınlandı" },
  unpublish: {
    label: "Yayından kaldır",
    question: "yayından kaldırılsın",
    done: "yayından kaldırıldı",
  },
};
const ORDER = Object.keys(MOVES) as RowMove[];

export type BatchResult = {
  id: number | string;
  outcome: "ok" | "skipped" | "failed";
  message?: string | null;
};

/** What there is to say about rows a batch changed, by row id. */
type Notes = Record<string, string[]>;

export const RowNotesContext = createContext<Notes>({});

/** A row's notes, for one of its cells. Read from context so that the columns stay as they are. */
export function RowNotes({ id }: { id: string }) {
  return useContext(RowNotesContext)[id]?.map((line) => (
    <span key={line} role="alert" className="mt-2 block rounded-md bg-amber-100 p-2 text-amber-900">
      {line}
    </span>
  ));
}

/** A publish warning needs the whole item, which the list row does not carry: reads each
 * published one. Why one could not be read is its note; nothing blocks. */
export async function publishNotes<T>(
  ids: string[],
  read: (id: string) => Promise<T>,
  subject: string,
  warningsFor: (item: T) => (string | null)[],
): Promise<Notes> {
  const entries = await Promise.all(
    ids.map(async (id) => {
      try {
        const lines = warningsFor(await read(id)).filter((l): l is string => !!l);
        return [id, lines] as const;
      } catch (e) {
        const reason = e instanceof ApiError ? e.message : "Beklenmeyen bir hata oluştu.";
        return [id, [`${subject} kontrol edilemedi: ${reason}`]] as const;
      }
    }),
  );
  return Object.fromEntries(entries.filter(([, lines]) => lines.length > 0));
}

/** The batch panel and its confirmation for a content list under the approval rule. A button
 * sends only the ticked rows whose own menu offers that move. */
export function useContentBatch<T>({
  rows,
  rowId,
  movesOf,
  owner,
  noun,
  selection,
  run,
  listKey,
  notesAfterPublish,
}: {
  rows: T[];
  rowId: (row: T) => string;
  movesOf: (row: T) => readonly RowMove[];
  /** The Owner publishes and unpublishes; Staff submit and withdraw. */
  owner: boolean;
  noun: string;
  selection: RowSelection;
  run: (action: RowMove, rows: T[]) => Promise<BatchResult[]>;
  /** What the list shows: notes go when it changes, as the ticks do. */
  listKey?: object;
  /** Warnings about what a publish put live, by row id. */
  notesAfterPublish?: (ids: string[]) => Promise<Notes>;
}) {
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const key = JSON.stringify(listKey ?? {});
  const [noted, setNoted] = useState<{ key: string; notes: Notes }>({ key, notes: {} });
  // Reset during render, like the ticks.
  if (noted.key !== key) setNoted({ key, notes: {} });
  /** Only the latest batch's notes are kept, however late an earlier one's arrive. */
  const latest = useRef(0);
  const chosen = rows.filter((r) => selection.selected.has(rowId(r)));
  const fitting = (action: RowMove) => chosen.filter((r) => movesOf(r).includes(action));
  const usual: RowMove[] = owner ? ["publish", "unpublish"] : ["submit", "withdraw"];

  const ask = (action: RowMove) => {
    const { label, question, done } = MOVES[action];
    const targets = fitting(action);
    setConfirmation({
      title: label,
      message: `${targets.length} ${noun} ${question} mı?`,
      run: async () => {
        const turn = ++latest.current;
        setNoted({ key, notes: {} });
        const results = await run(action, targets);
        reportBatch(results, { selection, rowId: (r) => String(r.id), noun, done });
        if (action !== "publish" || !notesAfterPublish) return;
        const live = results.filter((r) => r.outcome === "ok").map((r) => String(r.id));
        // Not awaited: the batch is done, so the confirmation closes.
        void notesAfterPublish(live).then((notes) => {
          if (turn === latest.current) setNoted({ key, notes });
        });
      },
    });
  };

  return {
    notes: noted.key === key ? noted.notes : {},
    batchBar: chosen.length > 0 && (
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-card p-2">
        <span>
          {chosen.length} {noun} seçili
        </span>
        {ORDER.filter((a) => usual.includes(a) || fitting(a).length > 0).map((action) => (
          <Button
            key={action}
            size="sm"
            variant={action === "publish" || action === "submit" ? "default" : "outline"}
            disabled={fitting(action).length === 0}
            onClick={() => ask(action)}
          >
            {MOVES[action].label} ({fitting(action).length}/{chosen.length})
          </Button>
        ))}
        <Button size="sm" variant="outline" onClick={() => selection.select([], {})}>
          Seçimi temizle
        </Button>
      </div>
    ),
    dialog: <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />,
  };
}
