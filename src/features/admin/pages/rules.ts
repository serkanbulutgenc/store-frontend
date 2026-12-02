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
