import { keepPreviousData, queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/lib/api/clients";
import type { components } from "../../../../api/specs/openapi-admin";
import type { ListSearch } from "../data-table/search";
import type { ProductBody } from "./schemas";

export type ProductStatus = components["schemas"]["ProductStatus"];
export type ProductOut = components["schemas"]["ProductOut"];
export type ProductListOut = components["schemas"]["ProductListOut"];
export type VariantOut = components["schemas"]["VariantOut"];
export type LowStockOut = components["schemas"]["LowStockOut"];
export type GoogleFeedOut = components["schemas"]["GoogleFeedOut"];
export type CategoryOut = components["schemas"]["CategoryOut"];
export type ColourOut = components["schemas"]["ColourOut"];
export type OptionOut = components["schemas"]["OptionOut"];
export type OptionValueOut = components["schemas"]["OptionValueOut"];
export type NamedOut = components["schemas"]["NamedOut"];
export type BrandOut = components["schemas"]["BrandOut"];

export type ProductsSearch = ListSearch & { status?: ProductStatus; category_id?: number };

const ROOT = ["admin"] as const;
export const keys = {
  products: [...ROOT, "products"] as const,
  product: (id: number) => [...ROOT, "products", "detail", id] as const,
  stock: [...ROOT, "stock"] as const,
  googleFeed: [...ROOT, "google-feed"] as const,
  images: (id: number) => [...ROOT, "products", "detail", id, "images"] as const,
  refs: [...ROOT, "refs"] as const,
};

export const productsQuery = (s: ProductsSearch) =>
  queryOptions({
    queryKey: [...keys.products, s],
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await adminApi.GET("/api/admin/products", {
          params: {
            query: {
              q: s.q,
              status: s.status,
              category_id: s.category_id,
              ordering: s.ordering,
              page: s.page,
              page_size: s.size,
            },
          },
        })
      ).data as components["schemas"]["PagedProductListOut"],
  });

export const productQuery = (id: number) =>
  queryOptions({
    queryKey: keys.product(id),
    queryFn: async () =>
      (
        await adminApi.GET("/api/admin/products/{product_id}", {
          params: { path: { product_id: id } },
        })
      ).data as ProductOut,
  });

export const lowStockQuery = (s: Pick<ListSearch, "page" | "size">) =>
  queryOptions({
    queryKey: [...keys.stock, "low", s],
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await adminApi.GET("/api/admin/stock/low", {
          params: { query: { page: s.page, page_size: s.size } },
        })
      ).data as components["schemas"]["PagedLowStockOut"],
  });

export const googleFeedQuery = queryOptions({
  queryKey: keys.googleFeed,
  queryFn: async () =>
    (await adminApi.GET("/api/admin/google-feed")).data as components["schemas"]["GoogleFeedOut"],
});

const ref = <const N extends string, T>(name: N, load: () => Promise<T>) =>
  queryOptions({ queryKey: [...keys.refs, name] as const, queryFn: load, staleTime: 5 * 60_000 });

export const categoriesQuery = queryOptions({
  queryKey: [...keys.refs, "categories"] as const,
  staleTime: 5 * 60_000,
  queryFn: async () => (await adminApi.GET("/api/admin/categories")).data as CategoryOut[],
  // While an image is still being processed, poll until its derivatives exist.
  refetchInterval: (q) =>
    q.state.data?.some((c) => c.image?.status === "processing") ? 2500 : false,
});
export const brandsQuery = queryOptions({
  queryKey: [...keys.refs, "brands"] as const,
  staleTime: 5 * 60_000,
  queryFn: async () => (await adminApi.GET("/api/admin/brands")).data as BrandOut[],
  // While a logo is still being processed, poll until its derivatives exist.
  refetchInterval: (q) =>
    q.state.data?.some((b) => b.logo_status === "processing") ? 2500 : false,
});
export const coloursQuery = ref(
  "colours",
  async () => (await adminApi.GET("/api/admin/colours")).data as ColourOut[],
);
export const optionsQuery = ref(
  "options",
  async () => (await adminApi.GET("/api/admin/options")).data as OptionOut[],
);

export const productClassesQuery = ref(
  "product-classes",
  async () =>
    (await adminApi.GET("/api/admin/product-classes"))
      .data as components["schemas"]["ProductClassOut"][],
);

/** Mutation that refreshes whatever the change can affect. */
function useInvalidating<V, R>(
  fn: (v: V) => Promise<R>,
  extra: readonly (readonly unknown[])[] = [],
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      await Promise.all(
        [keys.products, keys.stock, ...extra].map((queryKey) => qc.invalidateQueries({ queryKey })),
      );
    },
  });
}

export const useCreateProduct = () =>
  useInvalidating(
    async (body: ProductBody) =>
      (
        await adminApi.POST("/api/admin/products", {
          body: body as components["schemas"]["ProductIn"],
        })
      ).data as ProductOut,
  );

export const useUpdateProduct = (id: number) =>
  useInvalidating(
    async (body: Partial<ProductBody>) =>
      (
        await adminApi.PATCH("/api/admin/products/{product_id}", {
          params: { path: { product_id: id } },
          body: body as components["schemas"]["ProductPatch"],
        })
      ).data as ProductOut,
  );

export const useSetStatus = (id: number) =>
  useInvalidating(
    async (status: ProductStatus) =>
      (
        await adminApi.POST("/api/admin/products/{product_id}/status", {
          params: { path: { product_id: id } },
          body: { status },
        })
      ).data as ProductOut,
  );

/** Deletes a Product. Its own detail queries are dropped, not refetched (they would 404). */
export const useDeleteProduct = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      await adminApi.DELETE("/api/admin/products/{product_id}", {
        params: { path: { product_id: id } },
      });
      return id;
    },
    onSuccess: async (id) => {
      qc.removeQueries({ queryKey: keys.product(id) });
      await Promise.all(
        [keys.products, keys.stock].map((queryKey) => qc.invalidateQueries({ queryKey })),
      );
    },
  });
};

export const useDeleteVariant = () =>
  useInvalidating(async (id: number) => {
    await adminApi.DELETE("/api/admin/variants/{variant_id}", {
      params: { path: { variant_id: id } },
    });
  });

export const useCreateVariant = (productId: number) =>
  useInvalidating(
    async (body: components["schemas"]["VariantIn"]) =>
      (
        await adminApi.POST("/api/admin/products/{product_id}/variants", {
          params: { path: { product_id: productId } },
          body,
        })
      ).data as VariantOut,
  );

export type VariantGenerateOut = components["schemas"]["VariantGenerateOut"];

export const useGenerateVariants = (productId: number) =>
  useInvalidating(
    async (body: components["schemas"]["VariantGenerateIn"]) =>
      (
        await adminApi.POST("/api/admin/products/{product_id}/variants/generate", {
          params: { path: { product_id: productId } },
          body,
        })
      ).data as VariantGenerateOut,
  );

export const useSaveStockGrid = (productId: number) =>
  useInvalidating(
    async (body: components["schemas"]["StockGridIn"]) =>
      (
        await adminApi.POST("/api/admin/products/{product_id}/stock-grid", {
          params: { path: { product_id: productId } },
          body,
        })
      ).data as VariantOut[],
  );

export const useUpdateVariant = () =>
  useInvalidating(
    async (v: { id: number; body: components["schemas"]["VariantPatch"] }) =>
      (
        await adminApi.PATCH("/api/admin/variants/{variant_id}", {
          params: { path: { variant_id: v.id } },
          body: v.body,
        })
      ).data as VariantOut,
  );

export const useAdjustStock = () =>
  useInvalidating(
    async (v: { id: number; delta: number; reason: string }) =>
      (
        await adminApi.POST("/api/admin/variants/{variant_id}/stock-adjustments", {
          params: { path: { variant_id: v.id } },
          body: { delta: v.delta, reason: v.reason },
        })
      ).data as VariantOut,
  );

export type ProductImageOut = components["schemas"]["ProductImageOut"];

export const imagesQuery = (productId: number) =>
  queryOptions({
    queryKey: keys.images(productId),
    // While any image is still being processed, poll until its derivatives exist.
    refetchInterval: (q) => (q.state.data?.some((i) => i.status === "processing") ? 2500 : false),
    queryFn: async () =>
      (
        await adminApi.GET("/api/admin/products/{product_id}/images", {
          params: { path: { product_id: productId } },
        })
      ).data as ProductImageOut[],
  });

function useImageMutation<V, R>(productId: number, fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      await Promise.all(
        [keys.images(productId), keys.product(productId), keys.products].map((queryKey) =>
          qc.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}

export const useUpdateImage = (productId: number) =>
  useImageMutation(
    productId,
    async (v: { id: number; body: components["schemas"]["ProductImagePatch"] }) =>
      (
        await adminApi.PATCH("/api/admin/images/{image_id}", {
          params: { path: { image_id: v.id } },
          body: v.body,
        })
      ).data as ProductImageOut,
  );

export const useDeleteImage = (productId: number) =>
  useImageMutation(productId, async (id: number) => {
    await adminApi.DELETE("/api/admin/images/{image_id}", {
      params: { path: { image_id: id } },
    });
  });

export const useReorderImages = (productId: number) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: number[]) =>
      (
        await adminApi.POST("/api/admin/products/{product_id}/images/order", {
          params: { path: { product_id: productId } },
          body: { ids },
        })
      ).data as ProductImageOut[],
    // Show the new order straight away; the response (or a refetch on error) settles it.
    onMutate: async (ids) => {
      await qc.cancelQueries({ queryKey: keys.images(productId) });
      const prev = qc.getQueryData<ProductImageOut[]>(keys.images(productId));
      if (prev)
        qc.setQueryData(
          keys.images(productId),
          ids.map((id) => prev.find((i) => i.id === id)).filter(Boolean),
        );
      return { prev };
    },
    onError: (_e, _ids, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.images(productId), ctx.prev);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: keys.images(productId) }),
  });
};

/** The Size guide of one Product class; Owner and Staff both edit it. */
export const classGuideQuery = (classId: number) =>
  queryOptions({
    queryKey: [...keys.refs, "size-guide", classId] as const,
    queryFn: async () =>
      (
        await adminApi.GET("/api/admin/product-classes/{class_id}/size-guide", {
          params: { path: { class_id: classId } },
        })
      ).data as components["schemas"]["SizeGuideIO"],
  });

export const useSetClassGuide = (classId: number) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { text: string }) =>
      (
        await adminApi.PUT("/api/admin/product-classes/{class_id}/size-guide", {
          params: { path: { class_id: classId } },
          body,
        })
      ).data as components["schemas"]["SizeGuideIO"],
    // Every Product of the class shows this guide, and the audit log gained an entry.
    onSuccess: () =>
      Promise.all(
        [classGuideQuery(classId).queryKey, keys.products].map((queryKey) =>
          qc.invalidateQueries({ queryKey }),
        ),
      ),
  });
};

/** A list row's own publish or draft; the editor's `useSetStatus` is bound to one Product. */
export const useSetRowStatus = () =>
  useInvalidating(
    async (v: { id: number; status: ProductStatus }) =>
      (
        await adminApi.POST("/api/admin/products/{product_id}/status", {
          params: { path: { product_id: v.id } },
          body: { status: v.status },
        })
      ).data as ProductOut,
  );

export const useBulkSetStatus = () =>
  useInvalidating(
    async (body: components["schemas"]["BulkStatusIn"]) =>
      (await adminApi.POST("/api/admin/products/bulk/status", { body }))
        .data as components["schemas"]["BulkProductResult"][],
  );
