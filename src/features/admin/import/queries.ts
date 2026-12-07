import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/lib/api/clients";
import { keys } from "../catalog/queries";
import type { ImportPlan } from "./rules";
import type { ImportSource, StoreField, toBody, XmlInspection } from "./source-form";
import type { ImportRun, Preview, SavedMatches } from "./xml-import";

function formOf(file: File): FormData {
  const form = new FormData();
  form.append("file", file);
  return form;
}

/** Dry run: the API writes nothing. Row errors come back in the plan, not as a failure. */
export const usePreviewImport = () =>
  useMutation({
    mutationFn: async (file: File): Promise<ImportPlan> => {
      const { data } = await adminApi.POST("/api/admin/catalog/import/preview", {
        body: { file: file as unknown as string },
        bodySerializer: () => formOf(file),
      });
      return data as ImportPlan;
    },
  });

/** Applies the same file, all rows or none; a 422 lists every row error. */
export const useConfirmImport = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (file: File): Promise<ImportPlan> => {
      const { data } = await adminApi.POST("/api/admin/catalog/import/confirm", {
        body: { file: file as unknown as string },
        bodySerializer: () => formOf(file),
      });
      return data as ImportPlan;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.products });
      void queryClient.invalidateQueries({ queryKey: keys.stock });
      void queryClient.invalidateQueries({ queryKey: keys.refs });
    },
  });
};

// --- XML Import sources ---------------------------------------------------------

const SOURCES = ["admin", "import-sources"] as const;
const SOURCES_URL = "/api/admin/import-sources";

export const storeFieldsQuery = queryOptions({
  queryKey: [...SOURCES, "fields"],
  queryFn: async () =>
    (await adminApi.GET("/api/admin/import-sources/fields")).data as StoreField[],
});

export type Overwritable = { key: string; label: string; default: boolean };

/** The fields a re-import can be allowed to overwrite, and which are on by default. */
export const overwritableQuery = queryOptions({
  queryKey: [...SOURCES, "overwritable"],
  queryFn: async () =>
    (await adminApi.GET("/api/admin/import-sources/overwritable")).data as Overwritable[],
});

export const sourcesQuery = queryOptions({
  queryKey: SOURCES,
  queryFn: async () => (await adminApi.GET(SOURCES_URL)).data as ImportSource[],
});

export const sourceQuery = (id: number) =>
  queryOptions({
    queryKey: [...SOURCES, id],
    queryFn: async () =>
      (
        await adminApi.GET("/api/admin/import-sources/{source_id}", {
          params: { path: { source_id: id } },
        })
      ).data as ImportSource,
  });

export type InspectRequest = { file: File; item_path?: string; variant_path?: string };

/** Looks into the file; nothing is stored. A 422 carries the reason (unsafe, unreadable, too big). */
export const useInspectXml = () =>
  useMutation({
    mutationFn: async ({ file, item_path, variant_path }: InspectRequest) => {
      const form = new FormData();
      form.append("file", file);
      if (item_path) form.append("item_path", item_path);
      if (variant_path) form.append("variant_path", variant_path);
      const { data } = await adminApi.POST("/api/admin/import-sources/inspect", {
        body: { file: file as unknown as string },
        bodySerializer: () => form,
      });
      return data as XmlInspection;
    },
  });

export type SourceBody = ReturnType<typeof toBody>;

export const useSaveSource = (id?: number) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: SourceBody): Promise<ImportSource> => {
      const { data } =
        id === undefined
          ? await adminApi.POST(SOURCES_URL, { body })
          : await adminApi.PATCH("/api/admin/import-sources/{source_id}", {
              params: { path: { source_id: id } },
              body,
            });
      return data as ImportSource;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: SOURCES }),
  });
};

/** Deletes a source; a 409 says an import of it is still going. */
export const useDeleteSource = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      await adminApi.DELETE("/api/admin/import-sources/{source_id}", {
        params: { path: { source_id: id } },
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SOURCES, exact: true }),
  });
};

/** Saves only the matches; the rest of the source is left as it is. */
export const useSaveMatches = (id: number) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: SavedMatches): Promise<ImportSource> => {
      const { data } = await adminApi.PATCH("/api/admin/import-sources/{source_id}", {
        params: { path: { source_id: id } },
        body,
      });
      return data as ImportSource;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: SOURCES }),
  });
};

/** What importing this file would do. The API writes nothing. */
export const usePreviewXml = (sourceId: number) =>
  useMutation({
    mutationFn: async (file: File): Promise<Preview> => {
      const { data } = await adminApi.POST("/api/admin/import-sources/{source_id}/preview", {
        params: { path: { source_id: sourceId } },
        body: { file: file as unknown as string },
        bodySerializer: () => formOf(file),
      });
      return data as Preview;
    },
  });

/** The preview of the file read from the source's address; a failed fetch is a 422 with the reason. */
export const usePreviewFetch = (sourceId: number) =>
  useMutation({
    mutationFn: async (): Promise<Preview> => {
      const { data } = await adminApi.POST("/api/admin/import-sources/{source_id}/fetch/preview", {
        params: { path: { source_id: sourceId } },
      });
      return data as Preview;
    },
  });

/** Fetches the file again and runs it: nothing carries over from the preview. */
export const useStartFetchRun = (sourceId: number) =>
  useMutation({
    mutationFn: async ({ codes }: { codes: string[] }): Promise<ImportRun> => {
      const form = new FormData();
      for (const code of codes) form.append("codes", code);
      const { data } = await adminApi.POST("/api/admin/import-sources/{source_id}/fetch/runs", {
        params: { path: { source_id: sourceId } },
        body: { codes },
        bodySerializer: () => form,
      });
      return data as ImportRun;
    },
  });

export const useStartRun = (sourceId: number) =>
  useMutation({
    mutationFn: async ({ file, codes }: { file: File; codes: string[] }): Promise<ImportRun> => {
      const form = formOf(file);
      for (const code of codes) form.append("codes", code);
      const { data } = await adminApi.POST("/api/admin/import-sources/{source_id}/runs", {
        params: { path: { source_id: sourceId } },
        body: { file: file as unknown as string, codes },
        bodySerializer: () => form,
      });
      return data as ImportRun;
    },
  });

/** A run, polled until the background job has finished. */
export const runQuery = (sourceId: number, runId: number) =>
  queryOptions({
    queryKey: [...SOURCES, sourceId, "runs", runId],
    queryFn: async () =>
      (
        await adminApi.GET("/api/admin/import-sources/{source_id}/runs/{run_id}", {
          params: { path: { source_id: sourceId, run_id: runId } },
        })
      ).data as ImportRun,
    refetchInterval: (q) =>
      q.state.data && ["done", "failed"].includes(q.state.data.status) ? false : 1500,
  });
