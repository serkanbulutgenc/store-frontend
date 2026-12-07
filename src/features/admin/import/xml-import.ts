import type { components } from "../../../../api/specs/openapi-admin";

export type Preview = components["schemas"]["PreviewOut"];
export type PlannedItem = components["schemas"]["PlannedItemOut"];
export type FileValue = components["schemas"]["FileValueOut"];
export type ImportRun = components["schemas"]["ImportRunOut"];

export const STATUS_LABEL: Record<string, string> = {
  new: "Yeni",
  linked: "Bağlanır",
  known: "Daha önce alındı",
  skipped: "Atlanır",
};

export const OUTCOME_LABEL: Record<string, string> = {
  created: "Taslak olarak açıldı",
  linked: "Bağlandı",
  skipped: "Alınmadı",
  failed: "Hata",
};

/** New items are created; linked ones only remember the Variants the shop already has. */
export const isTickable = (item: Pick<PlannedItem, "status">) =>
  item.status === "new" || item.status === "linked";

export const tickableCodes = (items: PlannedItem[]) => items.filter(isTickable).map((i) => i.code);

export function toggleCode(codes: Set<string>, code: string): Set<string> {
  const next = new Set(codes);
  if (next.has(code)) next.delete(code);
  else next.add(code);
  return next;
}

/** What the Owner picked for the file's own values; null means "not chosen yet". */
export type MatchDraft = {
  categories: Record<string, { category: number | null; product_class: number | null }>;
  colours: Record<string, number | null>;
  sizes: Record<string, string | null>;
};

export type SavedMatches = {
  category_matches: Record<string, { category: number; product_class?: number | null }>;
  colour_matches: Record<string, number>;
  size_matches: Record<string, string>;
};

/** The saved matches plus every row the Owner finished choosing. */
export function matchesBody(saved: SavedMatches, draft: MatchDraft): SavedMatches {
  const category_matches = { ...saved.category_matches };
  for (const [value, pick] of Object.entries(draft.categories)) {
    if (pick.category != null) {
      category_matches[value] = { category: pick.category, product_class: pick.product_class };
    }
  }
  const colour_matches = { ...saved.colour_matches };
  for (const [value, id] of Object.entries(draft.colours)) {
    if (id != null) colour_matches[value] = id;
  }
  const size_matches = { ...saved.size_matches };
  for (const [value, size] of Object.entries(draft.sizes)) {
    if (size) size_matches[value] = size;
  }
  return { category_matches, colour_matches, size_matches };
}

export const runFinished = (run: Pick<ImportRun, "status">) =>
  run.status === "done" || run.status === "failed";

export function summariseRun(results: { outcome: string }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const r of results) counts[r.outcome] = (counts[r.outcome] ?? 0) + 1;
  return counts;
}
