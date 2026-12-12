import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { z } from "zod";
import { adminApi } from "@/lib/api/clients";
import { can, type Me } from "@/lib/api/me";
import type { components } from "../../../../api/specs/openapi-admin";
import { LOGO_ACCEPT, uploadBrandLogo, validateLogo } from "./brand-logo";
import { useReferenceBatch } from "./components/reference-batch";
import { type ListPaging, ReferenceScreen } from "./components/reference-screen";
import { brandsQuery, keys, type NamedOut } from "./queries";

const name = z.string().trim().min(1, "Ad gerekli.");
const brandSchema = z.object({ name, own_brand: z.string() });

const BATCH_DELETE = {
  label: "Sil",
  done: "silindi",
} as const;

type DeleteResult = components["schemas"]["BulkReferenceDeleteResult"];

const deleteQuestion = (noun: string) => (count: number) =>
  `${count} ${noun} kalıcı olarak silinsin mi?`;

function useSave<V, R = unknown>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    // Products and stock rows embed category and brand names.
    onSuccess: () =>
      Promise.all(
        [keys.refs, keys.products, keys.stock].map((queryKey) =>
          qc.invalidateQueries({ queryKey }),
        ),
      ),
  }).mutateAsync;
}

export function BrandsScreen({ me, ...paging }: { me: Me } & ListPaging) {
  const { data } = useSuspenseQuery(brandsQuery);
  const save = useSave(
    async ({ values, row }: { values: Record<string, string>; row?: NamedOut }) => {
      const body = { name: values.name as string, own_brand: values.own_brand === "true" };
      return row
        ? adminApi.PATCH("/api/admin/brands/{brand_id}", {
            params: { path: { brand_id: row.id } },
            body,
          })
        : adminApi.POST("/api/admin/brands", { body });
    },
  );
  const remove = useSave(async (id: number) =>
    adminApi.DELETE("/api/admin/brands/{brand_id}", { params: { path: { brand_id: id } } }),
  );
  const removeMany = useSave(
    async (ids: number[]) =>
      (await adminApi.POST("/api/admin/brands/bulk/delete", { body: { ids } }))
        .data as DeleteResult[],
  );
  const batch = useReferenceBatch({
    search: paging.search,
    rows: data,
    noun: "marka",
    moves:
      can(me, "manage_brands") && can(me, "delete_catalogue")
        ? [{ ...BATCH_DELETE, question: deleteQuestion("marka"), run: removeMany }]
        : [],
  });
  // The logo is sent after the Brand is saved, so the list is refreshed again once it is.
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: keys.refs });
  return (
    <ReferenceScreen
      {...paging}
      {...batch}
      title="Markalar"
      singular="marka"
      rows={data}
      canManage={can(me, "manage_brands")}
      canDelete={can(me, "delete_catalogue")}
      remove={{ run: (r) => remove(r.id), menuItemCount: (r) => r.menu_item_count }}
      columns={[
        {
          header: "Ad",
          cell: (r) => (
            <span className="inline-flex items-center gap-2">
              {r.logo_url && (
                <img src={r.logo_url} alt="" className="h-5 w-auto max-w-12 object-contain" />
              )}
              {r.name}
            </span>
          ),
        },
      ]}
      fields={[
        { name: "name", label: "Ad" },
        {
          name: "own_brand",
          label: "Kendi markamız",
          kind: "switch",
          hint: "Bu markanın barkodu olmayan varyantları için Google ekranında uyarı gösterilmez.",
        },
      ]}
      schema={brandSchema}
      defaults={(r) => ({ name: r?.name ?? "", own_brand: String(r?.own_brand ?? false) })}
      save={async (values, row) => {
        const saved = await save({ values, row });
        return { id: row?.id ?? (saved as { data?: { id: number } }).data?.id };
      }}
      image={{
        label: "Logo",
        inputLabel: "Logo dosyası seç",
        accept: LOGO_ACCEPT,
        validate: validateLogo,
        upload: async (id, file) => {
          await uploadBrandLogo(id, file).finally(refresh);
        },
        remove: async (id) => {
          await adminApi
            .DELETE("/api/admin/brands/{brand_id}/logo", { params: { path: { brand_id: id } } })
            .finally(refresh);
        },
        current: (r) =>
          r.logo_status ? { url: r.logo_url, status: r.logo_status, error: r.logo_error } : null,
      }}
    />
  );
}
