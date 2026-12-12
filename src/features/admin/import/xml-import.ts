import type { components } from "../../../../api/specs/openapi-admin";

export type Preview = components["schemas"]["PreviewOut"];
export type PlannedItem = components["schemas"]["PlannedItemOut"];
export type FileValue = components["schemas"]["FileValueOut"];
export type OptionFileValues = components["schemas"]["OptionFileValuesOut"];
export type ImportRun = components["schemas"]["ImportRunOut"];
export type PlannedChange = components["schemas"]["PlannedChangeOut"];

export const STATUS_LABEL: Record<string, string> = {
  new: "Yeni",
  linked: "Bağlanır",
  update: "Güncellenir",
  unchanged: "Değişmedi",
  skipped: "Atlanır",
};

export const OUTCOME_LABEL: Record<string, string> = {
  created: "Taslak olarak açıldı",
  updated: "Güncellendi",
  linked: "Bağlandı",
  skipped: "Alınmadı",
  failed: "Hata",
};

/** New items are created, linked ones only remember the Variants the shop already has, and
 * update items write what the source may overwrite. */
export const isTickable = (item: Pick<PlannedItem, "status">) =>
  item.status === "new" || item.status === "linked" || item.status === "update";

/** Updates of what was imported before are ticked up front; new items wait for the Owner. */
export const defaultTicked = (items: Pick<PlannedItem, "code" | "status">[]) =>
  new Set(items.filter((i) => i.status === "update").map((i) => i.code));

/** One change as a line: "Maliyet fiyatı: 199.90 → 210.00", "Stok (P1-K-M): 5 → 8". */
export const changeText = (c: Pick<PlannedChange, "label" | "old" | "new" | "variant">) =>
  `${c.variant ? `${c.label} (${c.variant})` : c.label}: ${c.old ?? "—"} → ${c.new ?? "—"}`;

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
  /** Option id -> the file's value -> the chosen value of that Option. */
  options: Record<number, Record<string, number | null>>;
};

export type SavedMatches = {
  category_matches: Record<string, { category: number; product_class?: number | null }>;
  option_matches: Record<string, Record<string, number>>;
};

/** The saved matches plus every row the Owner finished choosing. */
export function matchesBody(saved: SavedMatches, draft: MatchDraft): SavedMatches {
  const category_matches = { ...saved.category_matches };
  for (const [value, pick] of Object.entries(draft.categories)) {
    if (pick.category != null) {
      category_matches[value] = { category: pick.category, product_class: pick.product_class };
    }
  }
  const option_matches: SavedMatches["option_matches"] = {};
  for (const [optionId, matches] of Object.entries(saved.option_matches)) {
    option_matches[optionId] = { ...matches };
  }
  for (const [optionId, picks] of Object.entries(draft.options)) {
    for (const [value, id] of Object.entries(picks)) {
      if (id != null) option_matches[optionId] = { ...option_matches[optionId], [value]: id };
    }
  }
  return { category_matches, option_matches };
}

export const runFinished = (run: Pick<ImportRun, "status">) =>
  run.status === "done" || run.status === "failed" || run.status === "stopped";

export function summariseRun(results: { outcome: string }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const r of results) counts[r.outcome] = (counts[r.outcome] ?? 0) + 1;
  return counts;
}
