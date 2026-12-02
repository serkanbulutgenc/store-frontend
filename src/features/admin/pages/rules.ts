import type { components } from "../../../../api/specs/openapi-admin";

export type PageSummary = components["schemas"]["AdminStaticPageSummary"];
export type PageStatus = PageSummary["status"];

const STATUS_LABEL: Record<PageStatus, string> = {
  draft: "Taslak",
  pending_approval: "Onay bekliyor",
  published: "Yayında",
  unpublished: "Yayında değil",
};

export const statusLabel = (status: PageStatus) => STATUS_LABEL[status];

export const statusTone = (status: PageStatus): "neutral" | "good" | "warn" =>
  status === "published" ? "good" : status === "pending_approval" ? "warn" : "neutral";

type State = Pick<PageSummary, "status" | "is_required" | "has_pending_change">;

/** A Required page is always live: the Owner may edit it but never take it down. */
export const canUnpublish = (p: Pick<State, "status" | "is_required">) =>
  p.status === "published" && !p.is_required;

export const canDelete = (p: Pick<State, "is_required">) => !p.is_required;

/** A draft or unpublished page goes live; a live page's saved text goes live as a new version. */
export const canPublish = (p: Pick<State, "status">) =>
  p.status === "draft" || p.status === "unpublished";

/** The Owner decides a Staff change before editing, unpublishing or deleting the page. */
export function editBlockedText(p: Pick<State, "has_pending_change">): string | null {
  return p.has_pending_change
    ? "Bu sayfada bekleyen bir değişiklik var. Düzenlemeden, yayından kaldırmadan ya da silmeden önce “Onay bekleyenler” bölümünden onaylayın veya reddedin."
    : null;
}

/** Where a page opens on the Storefront. */
export const pagePath = (slug: string) => `/${slug}`;

export const SLUG_MAX = 100;
const FALLBACK_SLUG = "sayfa";
const TURKISH: Record<string, string> = {
  ç: "c",
  Ç: "c",
  ğ: "g",
  Ğ: "g",
  ı: "i",
  İ: "i",
  ö: "o",
  Ö: "o",
  ş: "s",
  Ş: "s",
  ü: "u",
  Ü: "u",
};

/**
 * The address the API makes from a title when none is typed (for the field's placeholder). The
 * API stays the judge: it also numbers an address that is taken or reserved.
 */
export function automaticSlug(title: string): string {
  const slug = [...title]
    .map((c) => TURKISH[c] ?? c)
    .join("")
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .toLowerCase()
    .replace(/[\s_-]+/g, "-")
    .slice(0, SLUG_MAX)
    .replace(/^-+|-+$/g, "");
  return slug || FALLBACK_SLUG;
}

/** Who is looking: the Owner decides, Staff write and send for approval. */
export type Viewer = { owner: boolean };

export type PageAction = "submit" | "withdraw";

/** The status moves on offer to Staff. The API checks who sent a waiting page. */
export function availableActions(p: Pick<State, "status">, who: Viewer): { action: PageAction }[] {
  if (who.owner) return [];
  if (p.status === "draft") return [{ action: "submit" }];
  if (p.status === "pending_approval") return [{ action: "withdraw" }];
  return [];
}

/** Where a save of the title and text goes: straight to the page, to its pending change (Staff
 * editing a live page), or nowhere. */
export type EditTarget = "page" | "pending-change" | "none";

export function editTarget(p: State, who: Viewer): EditTarget {
  if (who.owner) return p.status === "published" && p.has_pending_change ? "none" : "page";
  if (p.is_required) return "none";
  if (p.status === "draft") return "page";
  if (p.status === "published") return "pending-change";
  return "none";
}

/** The Owner may change the address any time. Staff only set it before the first publish: a
 * page that never went live has no versions. The API refuses the rest. */
export function slugEditable(p: Pick<State, "is_required">, who: Viewer, versions: number) {
  return who.owner || (!p.is_required && versions === 0);
}

/** Why the form cannot be saved, or what a Staff save does; null when nothing needs saying. */
export function editNote(p: State, who: Viewer): string | null {
  if (who.owner) return editBlockedText(p);
  if (p.is_required) return "Zorunlu sayfayı yalnızca sahip düzenleyebilir.";
  if (p.status === "pending_approval") return "Onay bekleyen sayfa düzenlenemez; önce geri çekin.";
  if (p.status === "unpublished")
    return "Yayından kaldırılan sayfayı yalnızca sahip düzenleyebilir.";
  if (p.status === "published")
    return "Yayındaki sayfada yaptığınız değişiklik sahibin onayına gider; onaylanana kadar yayında olan sürüm görünür.";
  return null;
}
