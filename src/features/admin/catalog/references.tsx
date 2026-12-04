import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";
import { adminApi } from "@/lib/api/clients";
import { ApiError } from "@/lib/api/errors";
import { can, type Me } from "@/lib/api/me";
import type { components } from "../../../../api/specs/openapi-admin";
import { LOGO_ACCEPT, uploadBrandLogo, validateLogo } from "./brand-logo";
import { useReferenceBatch } from "./components/reference-batch";
import { type ListPaging, ReferenceScreen } from "./components/reference-screen";
import {
  brandsQuery,
  type ColourOut,
  coloursQuery,
  keys,
  type NamedOut,
  type SupplierOut,
  suppliersQuery,
} from "./queries";

const name = z.string().trim().min(1, "Ad gerekli.");
const nameOnly = z.object({ name });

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
    // Products and stock rows embed category, brand, supplier and colour names.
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
  const save = useSave(async ({ values, row }: { values: { name: string }; row?: NamedOut }) =>
    row
      ? adminApi.PATCH("/api/admin/brands/{brand_id}", {
          params: { path: { brand_id: row.id } },
          body: values,
        })
      : adminApi.POST("/api/admin/brands", { body: values }),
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
      fields={[{ name: "name", label: "Ad" }]}
      schema={nameOnly}
      defaults={(r) => ({ name: r?.name ?? "" })}
      save={async (values, row) => {
        const saved = await save({ values: values as { name: string }, row });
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

export function SuppliersScreen({ me, ...paging }: { me: Me } & ListPaging) {
  const { data } = useSuspenseQuery(suppliersQuery);
  const save = useSave(
    async ({ values, row }: { values: { name: string; code: string }; row?: SupplierOut }) =>
      row
        ? adminApi.PATCH("/api/admin/suppliers/{supplier_id}", {
            params: { path: { supplier_id: row.id } },
            body: values,
          })
        : adminApi.POST("/api/admin/suppliers", { body: values }),
  );
  const remove = useSave(async (id: number) =>
    adminApi.DELETE("/api/admin/suppliers/{supplier_id}", {
      params: { path: { supplier_id: id } },
    }),
  );
  const removeMany = useSave(
    async (ids: number[]) =>
      (await adminApi.POST("/api/admin/suppliers/bulk/delete", { body: { ids } }))
        .data as DeleteResult[],
  );
  const batch = useReferenceBatch({
    search: paging.search,
    rows: data,
    noun: "tedarikçi",
    moves:
      can(me, "manage_suppliers") && can(me, "delete_catalogue")
        ? [{ ...BATCH_DELETE, question: deleteQuestion("tedarikçi"), run: removeMany }]
        : [],
  });
  return (
    <ReferenceScreen
      {...paging}
      {...batch}
      title="Tedarikçiler"
      singular="tedarikçi"
      rows={data}
      canManage={can(me, "manage_suppliers")}
      canDelete={can(me, "delete_catalogue")}
      remove={{ run: (r) => remove(r.id) }}
      columns={[
        { header: "Ad", cell: (r) => r.name },
        { header: "Kod", cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
      ]}
      fields={[
        { name: "name", label: "Ad" },
        { name: "code", label: "Kod" },
      ]}
      schema={z.object({ name, code: z.string().trim().min(1, "Kod gerekli.") })}
      defaults={(r) => ({ name: r?.name ?? "", code: r?.code ?? "" })}
      save={(values, row) => save({ values: values as { name: string; code: string }, row })}
    />
  );
}

export const hexSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Renk kodu #RRGGBB biçiminde olmalı.");

const COLOUR_SWITCHES = [
  { is_active: true, label: "Aktifleştir", verb: "aktifleştirilsin", done: "aktifleştirildi" },
  { is_active: false, label: "Pasifleştir", verb: "pasifleştirilsin", done: "pasifleştirildi" },
];

export function ColoursScreen({ me, ...paging }: { me: Me } & ListPaging) {
  const { data } = useSuspenseQuery(coloursQuery);
  const save = useSave(
    async ({
      values,
      row,
    }: {
      values: { name: string; hex_code: string; is_active: string };
      row?: ColourOut;
    }) =>
      row
        ? adminApi.PATCH("/api/admin/colours/{colour_id}", {
            params: { path: { colour_id: row.id } },
            body: {
              name: values.name,
              hex_code: values.hex_code,
              is_active: values.is_active === "true",
            },
          })
        : adminApi.POST("/api/admin/colours", {
            body: { name: values.name, hex_code: values.hex_code },
          }),
  );
  const remove = useSave(async (id: number) =>
    adminApi.DELETE("/api/admin/colours/{colour_id}", { params: { path: { colour_id: id } } }),
  );
  const setActive = useSave(async ({ id, is_active }: { id: number; is_active: boolean }) =>
    adminApi.PATCH("/api/admin/colours/{colour_id}", {
      params: { path: { colour_id: id } },
      body: { is_active },
    }),
  );
  const setActiveMany = useSave(
    async (body: components["schemas"]["BulkColourActiveIn"]) =>
      (await adminApi.POST("/api/admin/colours/bulk/active", { body }))
        .data as components["schemas"]["BulkColourResult"][],
  );
  const removeMany = useSave(
    async (ids: number[]) =>
      (await adminApi.POST("/api/admin/colours/bulk/delete", { body: { ids } }))
        .data as DeleteResult[],
  );
  const batch = useReferenceBatch({
    search: paging.search,
    rows: data,
    noun: "renk",
    moves: can(me, "manage_colours")
      ? [
          ...COLOUR_SWITCHES.map((s) => ({
            label: s.label,
            done: s.done,
            fits: (r: ColourOut) => r.is_active !== s.is_active,
            question: (count: number) => `${count} renk ${s.verb} mi?`,
            run: (ids: number[]) => setActiveMany({ ids, is_active: s.is_active }),
          })),
          ...(can(me, "delete_catalogue")
            ? [{ ...BATCH_DELETE, question: deleteQuestion("renk"), run: removeMany }]
            : []),
        ]
      : [],
  });
  async function flip(r: ColourOut) {
    try {
      await setActive({ id: r.id, is_active: !r.is_active });
      toast.success(r.is_active ? "Renk pasifleştirildi." : "Renk aktifleştirildi.");
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Beklenmeyen bir hata oluştu.");
    }
  }
  return (
    <ReferenceScreen
      {...paging}
      {...batch}
      title="Renkler"
      singular="renk"
      rows={data}
      canManage={can(me, "manage_colours")}
      canDelete={can(me, "delete_catalogue")}
      remove={{
        run: (r) => remove(r.id),
        alternative: (r) => ({
          label: "Pasifleştir",
          run: () => setActive({ id: r.id, is_active: false }),
          success: "Renk pasifleştirildi.",
        }),
      }}
      rowActions={(r) => [
        { label: r.is_active ? "Pasifleştir" : "Aktifleştir", onSelect: () => void flip(r) },
      ]}
      columns={[
        {
          header: "Renk",
          cell: (r) => (
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className="size-3 rounded-sm border border-border"
                style={{ background: r.hex_code }}
              />
              {r.name}
            </span>
          ),
        },
        { header: "Kod", cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
        { header: "Durum", cell: (r) => (r.is_active ? "Aktif" : "Pasif") },
      ]}
      fields={[
        { name: "name", label: "Ad" },
        { name: "hex_code", label: "Renk kodu", hint: "Örn. #6b2d5c", kind: "colour" },
        {
          name: "is_active",
          label: "Durum",
          kind: "select",
          editOnly: true,
          options: [
            { value: "true", label: "Aktif" },
            { value: "false", label: "Pasif" },
          ],
        },
      ]}
      schema={z.object({ name, hex_code: hexSchema, is_active: z.string() })}
      defaults={(r) => ({
        name: r?.name ?? "",
        hex_code: r?.hex_code ?? "#",
        is_active: String(r?.is_active ?? true),
      })}
      save={(values, row) =>
        save({ values: values as { name: string; hex_code: string; is_active: string }, row })
      }
    />
  );
}
