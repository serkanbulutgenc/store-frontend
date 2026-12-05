import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { notFound } from "@tanstack/react-router";
import { adminApi } from "@/lib/api/clients";
import { ApiError } from "@/lib/api/errors";
import type { components } from "../../../../api/specs/openapi-admin";
import type { RowMove } from "../components/status-row-menu";

export type PageRow = components["schemas"]["AdminStaticPageSummary"];
export type Page = components["schemas"]["AdminStaticPage"];
export type PageVersionRow = components["schemas"]["AdminStaticPageRow"];
export type PageVersion = components["schemas"]["AdminStaticPageVersion"];

const ROOT = ["admin", "pages"] as const;

/** Every page: the Required ones first, then the others by title. */
export const pagesAdminQuery = queryOptions({
  queryKey: [...ROOT, "list"],
  queryFn: async () => (await adminApi.GET("/api/admin/static-pages")).data as PageRow[],
});

const orNotFound = async <T>(run: () => Promise<T>): Promise<T> => {
  try {
    return await run();
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) throw notFound();
    throw e;
  }
};

export const pageAdminQuery = (page: string) =>
  queryOptions({
    queryKey: [...ROOT, "page", page],
    queryFn: () =>
      orNotFound(
        async () =>
          (await adminApi.GET("/api/admin/static-pages/{page}", { params: { path: { page } } }))
            .data as Page,
      ),
  });

export const pageVersionsQuery = (page: string) =>
  queryOptions({
    queryKey: [...ROOT, "versions", page],
    queryFn: () =>
      orNotFound(
        async () =>
          (
            await adminApi.GET("/api/admin/static-pages/{page}/versions", {
              params: { path: { page } },
            })
          ).data as PageVersionRow[],
      ),
  });

export const pageVersionQuery = (page: string, version: number) =>
  queryOptions({
    queryKey: [...ROOT, "version", page, version],
    // A saved version never changes.
    staleTime: Number.POSITIVE_INFINITY,
    queryFn: async () =>
      (
        await adminApi.GET("/api/admin/static-pages/{page}/versions/{version}", {
          params: { path: { page, version } },
        })
      ).data as PageVersion,
  });

/** What a change to a page makes stale: the Dashboard's lists, the Storefront's pages and links. */
export function useRefreshPages() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ROOT }),
      qc.invalidateQueries({ queryKey: ["store", "static-pages"] }),
      qc.invalidateQueries({ queryKey: ["store", "settings"] }),
      qc.invalidateQueries({ queryKey: ["admin", "settings"] }),
      qc.invalidateQueries({ queryKey: ["admin", "menus"] }),
      qc.invalidateQueries({ queryKey: ["admin", "approvals"] }),
    ]);
}

export function useCreatePage() {
  const refresh = useRefreshPages();
  return useMutation({
    mutationFn: async (body: components["schemas"]["StaticPageIn"]) =>
      (await adminApi.POST("/api/admin/static-pages", { body })).data as Page,
    onSuccess: refresh,
  });
}

/** Save the title and text. A live page's save goes live at once, as its next version. */
export function useSavePage(page: string) {
  const refresh = useRefreshPages();
  return useMutation({
    mutationFn: async (body: components["schemas"]["StaticPagePatch"]) =>
      (
        await adminApi.PATCH("/api/admin/static-pages/{page}", {
          params: { path: { page } },
          body,
        })
      ).data as Page,
    onSuccess: refresh,
  });
}

export function usePublishPage(page: string) {
  const refresh = useRefreshPages();
  return useMutation({
    mutationFn: async () =>
      (
        await adminApi.POST("/api/admin/static-pages/{page}/publish", {
          params: { path: { page } },
        })
      ).data as Page,
    onSuccess: refresh,
  });
}

export function useUnpublishPage(page: string) {
  const refresh = useRefreshPages();
  return useMutation({
    mutationFn: async () =>
      (
        await adminApi.POST("/api/admin/static-pages/{page}/unpublish", {
          params: { path: { page } },
        })
      ).data as Page,
    onSuccess: refresh,
  });
}

/** Leaves the refresh to the caller: it must move off the page before refetching it (404). */
export function useDeletePage(page: string) {
  return useMutation({
    mutationFn: async () =>
      adminApi.DELETE("/api/admin/static-pages/{page}", { params: { path: { page } } }),
  });
}

/** An empty address asks for one made from the current title. The old address redirects. */
export function useChangePageSlug(page: string) {
  const refresh = useRefreshPages();
  return useMutation({
    mutationFn: async (slug: string) =>
      (
        await adminApi.PUT("/api/admin/static-pages/{page}/slug", {
          params: { path: { page } },
          body: { slug },
        })
      ).data as Page,
    onSuccess: refresh,
  });
}

/** A Staff draft goes to the Owner for approval. */
export function useSubmitPage(page: string) {
  const refresh = useRefreshPages();
  return useMutation({
    mutationFn: async () =>
      (
        await adminApi.POST("/api/admin/static-pages/{page}/submit", {
          params: { path: { page } },
        })
      ).data as Page,
    onSuccess: refresh,
  });
}

/** Back to a draft; the API allows only the person who sent it. */
export function useWithdrawPage(page: string) {
  const refresh = useRefreshPages();
  return useMutation({
    mutationFn: async () =>
      (
        await adminApi.POST("/api/admin/static-pages/{page}/withdraw", {
          params: { path: { page } },
        })
      ).data as Page,
    onSuccess: refresh,
  });
}

/** One status move over many pages, named by key; each is answered for on its own. */
export function usePageBatch() {
  const refresh = useRefreshPages();
  return useMutation({
    mutationFn: async ({ action, ids }: { action: RowMove; ids: string[] }) =>
      (await adminApi.POST(`/api/admin/static-pages/bulk/${action}`, { body: { ids } }))
        .data as components["schemas"]["BulkStaticPageResult"][],
    onSettled: refresh,
  }).mutateAsync;
}
