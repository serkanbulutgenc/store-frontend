import { queryOptions } from "@tanstack/react-query";
import { notFound } from "@tanstack/react-router";
import { storeApi } from "@/lib/api/clients";
import { ApiError } from "@/lib/api/errors";
import type { components } from "../../../api/specs/openapi-store";
import type { StaticPageRow } from "./links";

export type StaticPage = components["schemas"]["StaticPageOut"];

const ROOT = ["store", "static-pages"] as const;

/** The title and current URL of every public Static page, for links to Required pages. */
export const staticPagesQuery = queryOptions({
  queryKey: [...ROOT, "list"],
  staleTime: 60_000,
  queryFn: async () => (await storeApi.GET("/api/store/static-pages")).data as StaticPageRow[],
});

/** One page by its current or an earlier URL; an unknown or non-public one is "not found". */
export const staticPageQuery = (slug: string) =>
  queryOptions({
    queryKey: [...ROOT, "page", slug],
    staleTime: 60_000,
    queryFn: async () => {
      try {
        return (
          await storeApi.GET("/api/store/static-pages/{slug}", { params: { path: { slug } } })
        ).data as StaticPage;
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) throw notFound();
        throw e;
      }
    },
  });
