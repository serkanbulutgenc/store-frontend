import { useForm } from "@tanstack/react-form";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Markdown } from "@/features/static-pages/markdown";
import { ApiError } from "@/lib/api/errors";
import { can, type Me } from "@/lib/api/me";
import { formatDate } from "@/lib/format";
import { showsRejection } from "../approvals/rules";
import { useCrumbLabel } from "../components/crumb-labels";
import { ConfirmDeleteDialog } from "../components/delete-confirm";
import { apiErrorToFormErrors } from "../forms/api-errors";
import { bind, Field, FormMessage } from "../forms/field";
import { MarkdownField } from "../forms/markdown-field";
import { useDirtyGuard } from "../forms/use-dirty-guard";
import {
  pageAdminQuery,
  pageVersionQuery,
  pageVersionsQuery,
  useDeletePage,
  usePublishPage,
  useRefreshPages,
  useSavePage,
  useSubmitPage,
  useUnpublishPage,
  useWithdrawPage,
} from "./queries";
import {
  availableActions,
  canDelete,
  canPublish,
  canUnpublish,
  editNote,
  editTarget,
  pagePath,
  slugEditable,
  statusLabel,
  statusTone,
} from "./rules";
import { hasText, isUnchanged, pageFormSchema } from "./schemas";
import { PageRedirects, PageSlugEditor } from "./slug-editor";

type PageWithChange = {
  pending_change: { submitted_by: string | null; updated_at: string } | null;
};

const message = (e: unknown) =>
  e instanceof ApiError ? e.message : "Beklenmeyen bir hata oluştu.";

type Fields = {
  title: string;
  body: string;
  pending_change: { title: string; body: string } | null;
};

/** The text the form starts from. Staff continue their waiting change; the Owner sees the page
 * as it is and decides the change from the queue. */
const fieldsOf = (p: Fields, owner: boolean) =>
  p.pending_change && !owner
    ? { title: p.pending_change.title, body: p.pending_change.body }
    : { title: p.title, body: p.body };

/** Edit one Static page: title and Markdown text, going live or to approval, its address and
 * its history. The Owner publishes; Staff save drafts and send them for approval. */
export function PageEditor({ page, me }: { page: string; me: Me }) {
  const { data: p } = useSuspenseQuery(pageAdminQuery(page));
  const { data: versions } = useSuspenseQuery(pageVersionsQuery(page));
  const save = useSavePage(page);
  const publish = usePublishPage(page);
  const unpublish = useUnpublishPage(page);
  const submit = useSubmitPage(page);
  const withdraw = useWithdrawPage(page);
  const del = useDeletePage(page);
  const refresh = useRefreshPages();
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  useCrumbLabel(page, p.title);

  const who = { owner: can(me, "manage_static_pages") };
  const target = editTarget(p, who);
  const note = editNote(p, who);
  const readOnly = target === "none";
  const live = p.status === "published";
  const current = fieldsOf(p, who.owner);
  const moves = availableActions(p, who).map((m) => m.action);

  const form = useForm({
    defaultValues: current,
    validators: {
      onSubmitAsync: async ({ value }) => {
        const parsed = pageFormSchema.safeParse(value);
        if (!parsed.success) {
          const fields: Record<string, string> = {};
          for (const issue of parsed.error.issues) fields[String(issue.path[0])] ??= issue.message;
          return { form: "Formdaki hataları düzeltin.", fields };
        }
        if (
          target === "page" &&
          live &&
          !window.confirm(
            `Sürüm ${(p.version ?? 0) + 1} olarak kaydedilsin mi? Mağazada hemen yayınlanır; eski sürüm silinmez ama geri alınamaz.`,
          )
        )
          return undefined;
        try {
          const saved = await save.mutateAsync(parsed.data);
          form.reset(fieldsOf(saved, who.owner));
          toast.success(
            target === "pending-change"
              ? "Değişiklik onaya gönderildi."
              : live
                ? `Sürüm ${saved.version} yayınlandı.`
                : "Taslak kaydedildi.",
          );
          return undefined;
        } catch (e) {
          return apiErrorToFormErrors(e);
        }
      },
    },
  });
  useDirtyGuard(form.state.isDirty && !form.state.isSubmitting);

  /** A draft or unpublished page goes live with what the form holds now. */
  async function publishNow() {
    setActionError(null);
    const parsed = pageFormSchema.safeParse(form.state.values);
    if (!parsed.success) return setActionError(parsed.error.issues[0]?.message ?? "Hata.");
    if (!hasText(parsed.data)) return setActionError("Yayınlamak için metin gerekli.");
    try {
      if (!isUnchanged(parsed.data, p)) await save.mutateAsync(parsed.data);
      const made = await publish.mutateAsync();
      form.reset({ title: made.title, body: made.body });
      toast.success("Sayfa yayınlandı.");
    } catch (e) {
      setActionError(message(e));
    }
  }

  /** A Staff draft goes to the Owner with what the form holds now. */
  async function sendForApproval() {
    setActionError(null);
    const parsed = pageFormSchema.safeParse(form.state.values);
    if (!parsed.success) return setActionError(parsed.error.issues[0]?.message ?? "Hata.");
    if (!hasText(parsed.data)) return setActionError("Onaya göndermek için metin gerekli.");
    try {
      if (!isUnchanged(parsed.data, current)) await save.mutateAsync(parsed.data);
      await submit.mutateAsync();
      toast.success("Onaya gönderildi.");
    } catch (e) {
      setActionError(message(e));
    }
  }

  async function takeBack() {
    setActionError(null);
    try {
      const back = await withdraw.mutateAsync();
      form.reset(fieldsOf(back, who.owner));
      toast.success("Geri çekildi.");
    } catch (e) {
      setActionError(message(e));
    }
  }

  async function takeDown() {
    setActionError(null);
    if (
      !window.confirm("Sayfa yayından kaldırılsın mı? Mağazada açılmaz; metni ve adresi korunur.")
    )
      return;
    try {
      await unpublish.mutateAsync();
      toast.success("Sayfa yayından kaldırıldı.");
    } catch (e) {
      setActionError(message(e));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold">{p.title}</h1>
        <Badge tone={statusTone(p.status)}>{statusLabel(p.status)}</Badge>
        {p.is_required && <Badge>Zorunlu</Badge>}
      </div>
      <p className="text-muted-foreground">
        {live ? (
          <>
            Şu an yayında: sürüm {p.version} ·{" "}
            <Link to={pagePath(p.slug) as "/"} className="underline" target="_blank">
              {pagePath(p.slug)}
            </Link>
          </>
        ) : p.status === "pending_approval" ? (
          who.owner ? (
            "Personel onaya gönderdi. “Onay bekleyenler” bölümünden onaylayın ya da reddedin."
          ) : (
            "Onay bekliyor. Sahip karar verene kadar düzenleyemezsiniz; isterseniz geri çekebilirsiniz."
          )
        ) : (
          "Mağazada görünmez."
        )}
      </p>
      {showsRejection(p) && (
        <p role="status" className="rounded-md bg-amber-100 p-2 text-amber-900">
          Reddedildi: {p.rejection_reason}
        </p>
      )}
      {p.pending_change && <PendingChange p={p} owner={who.owner} />}
      {note && (
        <p role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3">
          {note}
          {who.owner && p.has_pending_change && (
            <>
              {" "}
              <Link to="/admin/approvals" className="underline">
                Onay bekleyenleri aç
              </Link>
            </>
          )}
        </p>
      )}

      <form
        className="max-w-3xl space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void form.handleSubmit();
        }}
      >
        <form.Field name="title">
          {(f) => (
            <Field field={f} label="Başlık">
              <Input {...bind(f)} maxLength={200} disabled={readOnly} />
            </Field>
          )}
        </form.Field>
        <form.Field name="body">
          {(f) => (
            <Field
              field={f}
              label="Metin (Markdown)"
              hint="Başlık için #, liste için - veya 1., kalın için **metin**, bağlantı için [metin](/adres)."
            >
              <MarkdownField
                kind="static"
                rows={22}
                {...bind(f)}
                disabled={readOnly}
                noBlocks={p.is_required}
              />
            </Field>
          )}
        </form.Field>
        <form.Subscribe selector={(s) => s.errorMap.onSubmit}>
          {(err) => <FormMessage error={err} />}
        </form.Subscribe>
        {actionError && (
          <p role="alert" className="text-red-700">
            {actionError}
          </p>
        )}
        <form.Subscribe selector={(s) => ({ v: s.values, submitting: s.isSubmitting })}>
          {({ v, submitting }) => {
            const unchanged = isUnchanged(v, current);
            const busy =
              submitting ||
              publish.isPending ||
              unpublish.isPending ||
              submit.isPending ||
              withdraw.isPending;
            return (
              <div className="flex flex-wrap items-center gap-2">
                {!readOnly && (
                  <Button type="submit" size="sm" disabled={busy || unchanged}>
                    {target === "pending-change"
                      ? "Değişikliği onaya gönder"
                      : live
                        ? "Yeni sürüm olarak yayınla"
                        : "Taslağı kaydet"}
                  </Button>
                )}
                {moves.includes("submit") && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void sendForApproval()}
                  >
                    Onaya gönder
                  </Button>
                )}
                {moves.includes("withdraw") && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void takeBack()}
                  >
                    Geri çek
                  </Button>
                )}
                {who.owner && canPublish(p) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy || readOnly}
                    onClick={() => void publishNow()}
                  >
                    Yayınla
                  </Button>
                )}
                {who.owner && canUnpublish(p) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy || readOnly}
                    onClick={() => void takeDown()}
                  >
                    Yayından kaldır
                  </Button>
                )}
                {who.owner && canDelete(p) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy || readOnly}
                    onClick={() => setConfirmDelete(true)}
                  >
                    Sil
                  </Button>
                )}
                {unchanged && <span className="text-muted-foreground">Değişiklik yok.</span>}
              </div>
            );
          }}
        </form.Subscribe>
        {p.is_required && (
          <p className="text-muted-foreground">
            Zorunlu sayfa: her zaman yayındadır, yayından kaldırılamaz ve silinemez.
          </p>
        )}
      </form>

      <PageSlugEditor
        page={page}
        slug={p.slug}
        title={p.title}
        redirects={p.redirects}
        editable={slugEditable(p, who, versions.length)}
      />
      {!slugEditable(p, who, versions.length) && (
        <section aria-label="Adres" className="space-y-2">
          <h2 className="font-medium">Adres</h2>
          <p className="font-mono text-xs">{pagePath(p.slug)}</p>
          <p className="text-muted-foreground">Adresi yalnızca sahip değiştirebilir.</p>
          <PageRedirects redirects={p.redirects} />
        </section>
      )}

      <section aria-label="Sürüm geçmişi" className="space-y-2">
        <h2 className="font-medium">Sürüm geçmişi</h2>
        {versions.length === 0 ? (
          <p className="text-muted-foreground">Henüz yayınlanmış bir sürüm yok.</p>
        ) : (
          <ul className="divide-y rounded-md border">
            {versions.map((v) => (
              <li key={v.version} className="flex items-center justify-between gap-3 px-3 py-2">
                <span>
                  Sürüm {v.version} · {formatDate(v.created_at)}
                  {v.created_by ? ` · ${v.created_by}` : " · ilk yayın"}
                  <span className="block font-mono text-xs text-muted-foreground">
                    {pagePath(v.slug)}
                    {v.redirects.length > 0 &&
                      ` · eski adresler: ${v.redirects.map(pagePath).join(", ")}`}
                  </span>
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setViewing(viewing === v.version ? null : v.version)}
                >
                  {viewing === v.version ? "Gizle" : "Görüntüle"}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {viewing !== null && <OldVersion page={page} version={viewing} />}
      </section>

      <ConfirmDeleteDialog
        target={confirmDelete ? { key: page, name: p.title } : null}
        title="Sayfayı sil"
        touches={["tüm sürümleri ve adresleri"]}
        run={() => del.mutateAsync()}
        onDeleted={async () => {
          await navigate({ to: "/admin/pages" });
          await refresh();
        }}
        onClose={() => setConfirmDelete(false)}
        success="Sayfa silindi."
      />
    </div>
  );
}

/** What a Staff edit of the live page would change, until the Owner decides. */
function PendingChange({ p, owner }: { p: PageWithChange; owner: boolean }) {
  const change = p.pending_change;
  if (!change) return null;
  return (
    <section
      aria-labelledby="pending-title"
      className="space-y-1 rounded-md border border-amber-300 bg-amber-50 p-3"
    >
      <h2 id="pending-title" className="font-medium">
        Bekleyen değişiklik
      </h2>
      <p>
        {change.submitted_by ?? "Personel"} gönderdi ({formatDate(change.updated_at)}). Onaylanana
        kadar yayında olan sürüm görünür.
        {owner && (
          <>
            {" "}
            <Link to="/admin/approvals" className="underline">
              Farkı görmek için Onay bekleyenleri aç
            </Link>
          </>
        )}
      </p>
    </section>
  );
}

/** A saved version, read-only. */
function OldVersion({ page, version }: { page: string; version: number }) {
  const { data, isPending } = useQuery(pageVersionQuery(page, version));
  if (isPending || !data) return <div className="h-24 animate-pulse rounded-md bg-muted" />;
  return (
    <article className="rounded-md border bg-muted/30 p-4">
      <p className="mb-2 text-muted-foreground">
        Sürüm {data.version} (salt okunur): {data.title}
      </p>
      <Markdown kind="static" source={data.body} />
    </article>
  );
}
