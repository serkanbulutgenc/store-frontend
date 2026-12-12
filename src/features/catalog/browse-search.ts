import { z } from "zod";

export const SORTS = [
  "newest",
  "price_asc",
  "price_desc",
  "name_asc",
  "rating_desc",
  "popular",
  "relevance",
] as const;
export type Sort = (typeof SORTS)[number];
export const SORT_LABELS: Record<Sort, string> = {
  relevance: "Önerilen",
  newest: "En yeni",
  price_asc: "Fiyat: artan",
  price_desc: "Fiyat: azalan",
  name_asc: "İsim: A-Z",
  rating_desc: "En yüksek puan",
  popular: "Çok satanlar",
};

/** Sanity bound for a hand-typed `?page=`; the listing also clamps to the last real page. */
export const MAX_PAGE_PARAM = 500;

/** One value or a list, from a URL that may have been typed by hand. */
const list = <T extends z.ZodType>(item: T) =>
  z
    .union([z.array(item), item.transform((v) => [v])])
    .transform((a) => (Array.isArray(a) ? a : [a]) as z.infer<T>[])
    .optional()
    .catch(undefined);

const price = z.coerce.number().min(0).optional().catch(undefined);

/**
 * Listing state lives in the URL, so a list can be shared, reloaded and walked back. Every
 * field is optional and garbage falls back to "not set", which keeps default URLs clean.
 */
export const browseSearchSchema = z.object({
  q: z
    .union([z.string().trim().min(1), z.number().transform(String)])
    .optional()
    .catch(undefined),
  colour: list(z.number().int().positive()),
  size: list(z.string().min(1)),
  brand: list(z.number().int().positive()),
  option: list(z.number().int().positive()),
  /** Values of the store's variant Options (Renk, Beden, ...); `option` is the attribute filter. */
  option_value: list(z.number().int().positive()),
  price_min: price,
  price_max: price,
  in_stock: z.boolean().optional().catch(undefined),
  on_sale: z.boolean().optional().catch(undefined),
  sort: z.enum(SORTS).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(MAX_PAGE_PARAM).optional().catch(undefined),
});

export type BrowseSearch = z.infer<typeof browseSearchSchema>;

export function effectiveSort(s: Pick<BrowseSearch, "q" | "sort">): Sort {
  if (s.sort === "relevance") return s.q ? "relevance" : "newest";
  return s.sort ?? (s.q ? "relevance" : "newest");
}

type ListQuery = {
  category?: string;
  q?: string;
  colour?: number[];
  size?: string[];
  brand?: number[];
  option?: number[];
  option_value?: number[];
  price_min?: number;
  price_max?: number;
  in_stock: boolean;
  on_sale?: boolean;
  sort: Sort;
  page: number;
};

/** URL state to the API's query for one page of results. */
export function toListQuery(s: BrowseSearch, opts: { category?: string; page: number }): ListQuery {
  const q: ListQuery = {
    in_stock: s.in_stock ?? true,
    sort: effectiveSort(s),
    page: opts.page,
  };
  if (opts.category) q.category = opts.category;
  if (s.q) q.q = s.q;
  if (s.colour?.length) q.colour = s.colour;
  if (s.size?.length) q.size = s.size;
  if (s.brand?.length) q.brand = s.brand;
  if (s.option?.length) q.option = s.option;
  if (s.option_value?.length) q.option_value = s.option_value;
  if (s.price_min !== undefined) q.price_min = s.price_min;
  if (s.price_max !== undefined) q.price_max = s.price_max;
  if (s.on_sale) q.on_sale = true;
  return q;
}

/** The page in a location's search, which the loader gets unvalidated (`loaderSearch` drops it from the deps). */
export const locationPage = (search: unknown): number | undefined =>
  browseSearchSchema.parse(search ?? {}).page;

/** The pages `from` to `to`, `to` bounded so a URL cannot ask for millions of them. */
export function pageRange(from: number, to: number): number[] {
  const last = Math.min(Math.max(to, from), MAX_PAGE_PARAM);
  return Array.from({ length: last - from + 1 }, (_, i) => from + i);
}

/** The page a loader awaits on the server: `?page=N` is page N alone, so a crawler gets any page. */
export const ssrPageNumbers = (page: number | undefined) => [Math.max(page ?? 1, 1)];

/** The browser awaits no page, so a filter, sort or scroll shows skeleton cards instead of holding the old screen. */
export const loaderPageNumbers = (page: number | undefined) =>
  typeof window === "undefined" ? ssrPageNumbers(page) : [];

/** A page after the last one is a 404. Page 1 never is: an empty listing says so and stays a 200. */
export function pastLastPage(p: { page: number; total: number; page_size: number }): boolean {
  return p.page > 1 && (p.page - 1) * p.page_size >= p.total;
}

/**
 * Where the list on screen starts. Opening `?page=N` shows page N alone; scrolling bumps the
 * page in the URL and the list grows from the same start, so Back from a Product finds it
 * again. The `runs` map lives in memory: a reload or a crawler starts at N. Another filter
 * set, or a page before the start (the previous link), starts a new run.
 */
export function runStart(runs: Map<string, number>, key: string, page: number): number {
  const start = runs.get(key);
  if (start !== undefined && start <= page) return start;
  runs.set(key, page);
  return page;
}

/** Applies a filter change: the page resets and values equal to the default are removed. */
export function withFilters(current: BrowseSearch, patch: Partial<BrowseSearch>): BrowseSearch {
  const merged: Record<string, unknown> = { ...current, ...patch };
  delete merged.page;
  for (const [k, v] of Object.entries(merged)) {
    if (v === undefined || (Array.isArray(v) && v.length === 0)) delete merged[k];
  }
  if (merged.in_stock === true) delete merged.in_stock;
  return merged as BrowseSearch;
}

export function toggleValue<T>(values: readonly T[] | undefined, value: T): T[] {
  const current = values ?? [];
  return current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
}

/**
 * The patch for ticking or unticking one Option value. The API says which values are chosen,
 * including those an old `?colour=` or `?size=` link chose, so the new list starts from them
 * and the old parameters go: the first click turns an old link into the current kind.
 */
export function toggleOptionValue(
  facets: { variant_options: { values: { id: number; selected: boolean }[] }[] },
  valueId: number,
): Pick<BrowseSearch, "option_value" | "colour" | "size"> {
  const chosen = facets.variant_options.flatMap((o) =>
    o.values.filter((v) => v.selected).map((v) => v.id),
  );
  return { option_value: toggleValue(chosen, valueId), colour: undefined, size: undefined };
}

/** Identifies the filter/sort set of a listing, whatever page of it is shown. */
export const listKey = (s: BrowseSearch, category?: string): string =>
  JSON.stringify(toListQuery(s, { category, page: 1 }));

/**
 * For `loaderDeps`. The page is left out on the server too: the loader's key is part of the
 * state the server hands the browser, so a key that differs there makes the browser run the
 * loader again with no seed and render skeletons over the server's cards (React error 418).
 * A scroll bumps the page and must not re-run the loader either, which awaits no page in the
 * browser. The loader reads the page from the location (`location.search.page`).
 */
export const loaderSearch = (s: BrowseSearch): BrowseSearch => ({ ...s, page: undefined });
