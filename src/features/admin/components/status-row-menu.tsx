import { useState } from "react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api/errors";
import { type RowAction, RowMenu } from "../data-table/data-table";
import { ConfirmDialog } from "./confirm-dialog";

/** The status moves a content list offers on a row. Approve and reject need the whole item,
 * so they stay in the editor and the approvals queue. */
const ROW_MOVES = ["submit", "withdraw", "publish", "unpublish"] as const;
export type RowMove = (typeof ROW_MOVES)[number];

export type MoveSpec = { action: RowMove; label: string; success: string };

export const rowMoves = <A extends string>(
  moves: readonly { action: A; label: string; success: string }[],
) =>
  moves.filter((m): m is { action: A & RowMove; label: string; success: string } =>
    (ROW_MOVES as readonly string[]).includes(m.action),
  );

const VERB = { publish: "yayınlansın", unpublish: "yayından kaldırılsın" };

/** What the publish confirmation adds after reading the item, which the list row does not
 * carry: the editor's warnings, or why they could not be checked. Neither blocks. */
export function publishCheck<T>(
  asked: boolean,
  detail: { data: T | undefined; error: unknown; isFetching: boolean },
  subject: string,
  warningsFor: (data: T) => (string | null)[],
): { waiting: boolean; notes: string[] } {
  if (!asked) return { waiting: false, notes: [] };
  if (detail.isFetching) return { waiting: true, notes: [`${subject} kontrol ediliyor…`] };
  if (detail.error) {
    const reason =
      detail.error instanceof ApiError ? detail.error.message : "Beklenmeyen bir hata oluştu.";
    return { waiting: false, notes: [`${subject} kontrol edilemedi: ${reason}`] };
  }
  const lines = detail.data ? warningsFor(detail.data) : [];
  return { waiting: false, notes: lines.filter((l): l is string => !!l) };
}

/** A row's "⋯" menu: its status moves, between the row's other actions. Publish and unpublish
 * change what Shoppers see, so they are confirmed; submit and withdraw run at once. A row with
 * nothing to offer gets no menu. */
export function StatusRowMenu({
  name,
  moves,
  run,
  notes,
  waiting,
  onConfirming,
  before = [],
  after = [],
}: {
  name: string;
  /** Items above and below the moves, e.g. edit and delete. */
  before?: RowAction[];
  after?: RowAction[];
  moves: MoveSpec[];
  run: (action: RowMove) => Promise<unknown>;
  /** Warnings under the question. */
  notes?: string[];
  waiting?: boolean;
  /** Which move is being confirmed, for a caller that loads something for `note`. */
  onConfirming?: (action: RowMove | null) => void;
}) {
  const [asking, setAsking] = useState<MoveSpec | null>(null);
  const ask = (move: MoveSpec | null) => {
    setAsking(move);
    onConfirming?.(move?.action ?? null);
  };

  async function perform(move: MoveSpec) {
    await run(move.action);
    toast.success(move.success);
  }
  function select(move: MoveSpec) {
    if (move.action === "publish" || move.action === "unpublish") return ask(move);
    perform(move).catch((e) =>
      toast.error(e instanceof ApiError ? e.message : "Beklenmeyen bir hata oluştu."),
    );
  }

  const actions = [
    ...before,
    ...moves.map((m) => ({ label: m.label, onSelect: () => select(m) })),
    ...after,
  ];
  if (actions.length === 0) return null;
  return (
    <>
      <RowMenu name={name} actions={actions} />
      <ConfirmDialog
        confirmation={
          asking && {
            title: asking.label,
            message: (
              <>
                “{name}” {VERB[asking.action as keyof typeof VERB]} mı?
                {notes?.map((line) => (
                  <span
                    key={line}
                    role="alert"
                    className="mt-2 block rounded-md bg-amber-100 p-2 text-amber-900"
                  >
                    {line}
                  </span>
                ))}
              </>
            ),
            waiting,
            run: () => perform(asking),
          }
        }
        onClose={() => ask(null)}
      />
    </>
  );
}
