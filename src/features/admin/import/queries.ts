import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/lib/api/clients";
import { keys } from "../catalog/queries";
import type { ImportPlan } from "./rules";
import type { ImportSource, StoreField, XmlInspection } from "./source-form";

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

export type SourceBody = Omit<ImportSource, "id" | "updated_at">;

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
