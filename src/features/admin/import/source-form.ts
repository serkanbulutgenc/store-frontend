import type { components } from "../../../../api/specs/openapi-admin";

export type ImportSource = components["schemas"]["ImportSourceOut"];
export type StoreField = components["schemas"]["StoreFieldOut"];
export type XmlInspection = components["schemas"]["XmlInspectionOut"];
export type XmlElement = components["schemas"]["XmlElementOut"];
export type XmlField = components["schemas"]["XmlFieldOut"];

export type Shape = "nested" | "flat";
export type SourceForm = {
  name: string;
  shape: Shape;
  item_path: string;
  variant_path: string;
  group_field: string;
  mapping: Record<string, string>;
  stock_mode: StockMode;
  price_markup: string; // "" means the file's price as it is
  price_round: number;
  default_product_class: number | null;
  overwrite: string[]; // what a re-import may overwrite
  url: string; // where "fetch now" reads the file; it may carry a token
  fetch_every_minutes: number | null; // null means off; needs an address
};

/** The slider's positions: off, then the periods the API takes, in minutes. */
export const PERIOD_STEPS = [
  null,
  5,
  10,
  15,
  30,
  45,
  60,
  120,
  180,
  240,
  360,
  480,
  720,
  1080,
  1440,
  2160,
  2880,
] as const;

/** How often a source is fetched, in words (the list and the slider). */
export const scheduleLabel = (minutes: number | null) => {
  if (minutes === null) return "Kapalı";
  if (minutes < 60) return `${minutes} dakikada bir`;
  return minutes === 60 ? "Saatte bir" : `${minutes / 60} saatte bir`;
};

/** The mapping key of the file field that holds a Variant's value of this Option. */
export const optionKey = (optionId: number) => `option:${optionId}`;

export type StockMode = "theirs" | "mine";
export const ROUNDINGS = [1, 5, 10] as const;

export const emptyForm = (): SourceForm => ({
  name: "",
  shape: "nested",
  item_path: "",
  variant_path: "",
  group_field: "",
  mapping: {},
  stock_mode: "theirs",
  price_markup: "",
  price_round: 1,
  default_product_class: null,
  overwrite: [],
  url: "",
  fetch_every_minutes: null,
});

export const toForm = (s: ImportSource): SourceForm => ({
  name: s.name,
  shape: s.shape as Shape,
  item_path: s.item_path,
  variant_path: s.variant_path,
  group_field: s.group_field,
  mapping: { ...s.mapping },
  stock_mode: s.stock_mode as StockMode,
  price_markup: s.price_markup ?? "",
  price_round: s.price_round,
  default_product_class: s.default_product_class ?? null,
  overwrite: [...s.overwrite],
  url: s.url ?? "",
  fetch_every_minutes: s.fetch_every_minutes,
});

/** The API body: only what belongs to the chosen shape, blank mappings dropped. */
export function toBody(form: SourceForm) {
  const mapping: Record<string, string> = {};
  for (const [key, path] of Object.entries(form.mapping)) {
    if (path.trim()) mapping[key] = path.trim();
  }
  const nested = form.shape === "nested";
  return {
    name: form.name.trim(),
    shape: form.shape,
    item_path: form.item_path,
    variant_path: nested ? form.variant_path : "",
    group_field: nested ? "" : form.group_field,
    mapping,
    stock_mode: form.stock_mode,
    price_markup: form.price_markup.trim().replace(",", ".") || null,
    price_round: form.price_round,
    default_product_class: form.default_product_class,
    overwrite: form.overwrite,
    url: form.url.trim(),
    // Without an address nothing can be fetched, so the schedule is off whatever was chosen.
    fetch_every_minutes: form.url.trim() ? form.fetch_every_minutes : null,
  };
}

/** What the Owner still has to choose, by its Turkish name. The API checks again. */
export function missingRequired(form: SourceForm, fields: StoreField[]): string[] {
  const missing: string[] = [];
  if (!form.name.trim()) missing.push("Kaynak adı");
  if (!form.item_path) missing.push("Ürün öğesi");
  if (form.shape === "nested" && !form.variant_path) missing.push("Varyant öğesi");
  if (form.shape === "flat" && !form.group_field) missing.push("Ürünleri bağlayan alan");
  for (const f of fields) {
    if (f.required_for.includes(form.shape) && !form.mapping[f.key]?.trim()) {
      missing.push(f.label);
    }
  }
  return missing;
}

/**
 * The file fields a store field can be mapped to: the product's for product fields, the variant's
 * for variant fields (a flat row's for both). The saved path stays offered when the file does not
 * have it, or when no file has been uploaded yet.
 */
export function choicesFor(
  level: string,
  shape: Shape,
  inspection: XmlInspection | null,
  current: string,
): XmlField[] {
  const own =
    level === "variant" && shape === "nested" ? inspection?.variant_fields : inspection?.fields;
  const choices = [...(own ?? [])];
  if (current && !choices.some((c) => c.path === current)) {
    choices.push({ path: current, samples: [], repeated: false });
  }
  return choices;
}

export const itemCandidates = (elements: XmlElement[]) => elements;

export const variantCandidates = (elements: XmlElement[], itemPath: string) =>
  itemPath ? elements.filter((e) => e.path.startsWith(`${itemPath}/`)) : [];

export const sampleText = (samples: string[]) => samples.join(" · ");

/** The host of an address, for lists: the rest of it may carry a token and is never shown there. */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}
