import { useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { MarkdownText } from "@/components/markdown-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { StarsInline } from "@/features/reviews/components/stars";
import { reviewStatusLabel } from "@/features/reviews/format";
import { formatDate } from "@/lib/format";
import { type Confirmation, ConfirmDialog } from "../components/confirm-dialog";
import { reportBatch } from "../components/report-batch";
import { useRowSelection } from "../data-table/selection";
import {
  type AdminReview,
  adminReviewsQuery,
  type ReviewsSearch,
  useApproveReview,
  useBulkSetReviewStatus,
  useDeleteAdminReview,
  useRejectReview,
} from "./queries";

const STATUSES = ["pending", "published", "rejected"] as const;

/** Approve and reject, for one card or the ticked Reviews. */
const MOVES = [
  { to: "published", label: "Onayla", done: "yayınlandı", question: "onaylanıp yayınlansın mı?" },
  { to: "rejected", label: "Reddet", done: "reddedildi", question: "reddedilsin mi?" },
] as const;
type Move = (typeof MOVES)[number];

type Tick = { checked: boolean; onChange: (checked: boolean) => void; failure?: string };

/** `tick` is given only to those who may moderate. */
function ReviewCard({ review, tick }: { review: AdminReview; tick?: Tick }) {
  const approve = useApproveReview();
  const reject = useRejectReview();
  const remove = useDeleteAdminReview();
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const busy = approve.isPending || reject.isPending || remove.isPending;

  async function run(fn: () => Promise<unknown>, ok: string) {
    try {
      await fn();
      toast.success(ok);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "İşlem yapılamadı.");
    }
  }

  /** Approving and rejecting change what Shoppers see, so both are confirmed. */
  const confirmMove = (move: Move, change: () => Promise<unknown>, ok: string) =>
    setConfirmation({
      title: move.label,
      message: `“${review.product_title}” yorumu ${move.question}`,
      run: async () => {
        await change();
        toast.success(ok);
      },
    });
  const [approval, rejection] = MOVES;

  return (
    <li className="space-y-3 rounded-md border border-border bg-card p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {tick && (
          <input
            type="checkbox"
            // One Review per Shopper and Product, so the pair names the card.
            aria-label={`${review.product_title}, ${review.author_email} seç`}
            checked={tick.checked}
            onChange={(e) => tick.onChange(e.target.checked)}
          />
        )}
        <strong>{review.product_title}</strong>
        <StarsInline stars={review.stars} />
        <Badge tone={review.status === "pending" ? "warn" : "neutral"}>
          {reviewStatusLabel(review.status)}
        </Badge>
        <span className="text-xs text-muted-foreground">
          {review.author} ({review.author_email}) · {formatDate(review.updated_at)}
          {review.moderated_by && ` · ${review.moderated_by}`}
        </span>
      </div>
      {tick?.failure && <p className="text-sm text-red-700">{tick.failure}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <h3 className="mb-1 text-xs font-medium uppercase text-muted-foreground">Görünüm</h3>
          <MarkdownText source={review.body} className="text-sm" />
        </div>
        <div>
          <h3 className="mb-1 text-xs font-medium uppercase text-muted-foreground">Kaynak</h3>
          <pre className="whitespace-pre-wrap break-words rounded-md bg-muted p-2 text-xs">
            {review.body}
          </pre>
        </div>
      </div>
      {tick && (
        <div className="flex flex-wrap gap-2">
          {review.status !== "published" && (
            <Button
              size="sm"
              disabled={busy}
              onClick={() =>
                confirmMove(approval, () => approve.mutateAsync(review.id), "Yorum yayınlandı.")
              }
            >
              Onayla
            </Button>
          )}
          {review.status !== "rejected" && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() =>
                confirmMove(rejection, () => reject.mutateAsync(review.id), "Yorum reddedildi.")
              }
            >
              Reddet
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => {
              if (!window.confirm("Bu değerlendirme kalıcı olarak silinsin mi?")) return;
              void run(() => remove.mutateAsync(review.id), "Değerlendirme silindi.");
            }}
          >
            Sil
          </Button>
        </div>
      )}
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </li>
  );
}

export function ReviewsScreen({
  search,
  onSearchChange,
  canManage,
}: {
  search: ReviewsSearch;
  onSearchChange: (patch: Partial<ReviewsSearch>) => void;
  canManage: boolean;
}) {
  const { data } = useSuspenseQuery(adminReviewsQuery(search));
  const pages = Math.max(1, Math.ceil(data.total / data.page_size));
  const bulkSetStatus = useBulkSetReviewStatus();
  const selection = useRowSelection(search);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const chosen = data.items.filter((r) => selection.selected.has(String(r.id)));
  const fitting = (move: Move) => chosen.filter((r) => r.status !== move.to);
  const tick = (id: string, checked: boolean) => {
    const next = new Set(selection.selected);
    if (checked) next.add(id);
    else next.delete(id);
    selection.select(next);
  };
  const confirmBatch = (move: Move) => {
    const ids = fitting(move).map((r) => r.id);
    setConfirmation({
      title: move.label,
      message: `${ids.length} yorum ${move.question}`,
      run: async () => {
        const results = await bulkSetStatus.mutateAsync({ ids, status: move.to });
        reportBatch(results, {
          selection,
          rowId: (r) => String(r.id),
          noun: "yorum",
          done: move.done,
        });
      },
    });
  };
  // Acting on the last item of a later page leaves that page empty: step back.
  useEffect(() => {
    if (data.items.length === 0 && search.page > pages) onSearchChange({ page: pages });
  }, [data.items.length, search.page, pages, onSearchChange]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">Yorumlar</h1>
        <Select
          aria-label="Duruma göre filtrele"
          className="w-44"
          value={search.status}
          onChange={(e) =>
            onSearchChange({ status: e.target.value as ReviewsSearch["status"], page: 1 })
          }
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {reviewStatusLabel(s)}
            </option>
          ))}
        </Select>
      </div>
      <p className="text-sm text-muted-foreground">
        Yalnızca metin içeren değerlendirmeler burada incelenir; yıldızlar hemen yayınlanır.
      </p>
      {data.items.length === 0 && <p>Bu durumda yorum yok.</p>}
      {canManage && data.items.length > 0 && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={chosen.length === data.items.length}
            onChange={(e) =>
              selection.select(e.target.checked ? data.items.map((r) => String(r.id)) : [])
            }
          />
          Sayfadaki tümünü seç
        </label>
      )}
      {canManage && chosen.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-card p-2">
          <span>{chosen.length} yorum seçili</span>
          {MOVES.map((move) => (
            <Button
              key={move.to}
              size="sm"
              variant={move.to === "published" ? "default" : "outline"}
              disabled={fitting(move).length === 0}
              onClick={() => confirmBatch(move)}
            >
              {move.label} ({fitting(move).length}/{chosen.length})
            </Button>
          ))}
          <Button size="sm" variant="outline" onClick={() => selection.select([], {})}>
            Seçimi temizle
          </Button>
        </div>
      )}
      <ul className="space-y-3">
        {data.items.map((r) => {
          const id = String(r.id);
          return (
            <ReviewCard
              key={r.id}
              review={r}
              tick={
                canManage
                  ? {
                      checked: selection.selected.has(id),
                      onChange: (checked) => tick(id, checked),
                      failure: selection.failures[id],
                    }
                  : undefined
              }
            />
          );
        })}
      </ul>
      {pages > 1 && (
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={search.page <= 1}
            onClick={() => onSearchChange({ page: search.page - 1 })}
          >
            Önceki
          </Button>
          <span className="text-sm">
            {search.page} / {pages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={search.page >= pages}
            onClick={() => onSearchChange({ page: search.page + 1 })}
          >
            Sonraki
          </Button>
        </div>
      )}
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
    </div>
  );
}
