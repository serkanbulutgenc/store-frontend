import type { components } from "../../../api/specs/openapi-store";

export type StaticPageRow = components["schemas"]["StaticPageRow"];

/** The keys of the Required pages the Storefront links to by itself. */
export type RequiredPageKey =
  | "distance_sales_contract"
  | "pre_information_form"
  | "returns_withdrawal"
  | "privacy_notice";

/** A Required page's current URL. The Owner may change it, so it is looked up by key; null
 * when the list is not loaded or has no such page. */
export function requiredPagePath(
  pages: StaticPageRow[] | undefined,
  key: RequiredPageKey,
): string | null {
  const page = pages?.find((p) => p.page === key);
  return page ? `/${page.slug}` : null;
}
