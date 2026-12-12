import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { z } from "zod";
import { adminApi } from "@/lib/api/clients";
import { can, type Me } from "@/lib/api/me";
import type { components } from "../../../../api/specs/openapi-admin";
import { AGE_GROUP_OPTIONS, GENDER_OPTIONS } from "./audience";
import { ClassOptionsField } from "./components/class-options-field";
import { useReferenceBatch } from "./components/reference-batch";
import { type ListPaging, ReferenceScreen } from "./components/reference-screen";
import { hasSizeOption, parsePicks, picksOf, samePicks } from "./option-picks";
import {
  classFormSchema,
  classLocks,
  type ProductClassForm,
  toClassBody,
} from "./product-class-form";
import { keys, optionsQuery, productClassesQuery } from "./queries";

export function ProductClassesScreen({ me, ...paging }: { me: Me } & ListPaging) {
  const { data } = useSuspenseQuery(productClassesQuery);
  const { data: allOptions } = useSuspenseQuery(optionsQuery);
  const qc = useQueryClient();
  const navigate = useNavigate();
  // Product editors, imports and the shipping screen read classes too.
  const refresh = () =>
    Promise.all(
      [keys.refs, keys.products, ["admin", "shipping"]].map((queryKey) =>
        qc.invalidateQueries({ queryKey }),
      ),
    );
  const save = useMutation({
    mutationFn: async ({
      values,
      row,
    }: {
      values: ProductClassForm;
      row?: (typeof data)[number];
    }) => {
      const body = toClassBody(values);
      const picks = parsePicks(values.options);
      if (!row)
        return adminApi.POST("/api/admin/product-classes", { body: { ...body, options: picks } });
      const saved = await adminApi.PATCH("/api/admin/product-classes/{class_id}", {
        params: { path: { class_id: row.id } },
        body,
      });
      // A class with Products has its Options locked: they are only sent when changed.
      if (!samePicks(picks, picksOf(row.options))) {
        await adminApi.PUT("/api/admin/product-classes/{class_id}/options", {
          params: { path: { class_id: row.id } },
          body: { options: picks },
        });
      }
      return saved;
    },
    onSuccess: refresh,
  }).mutateAsync;
  const remove = useMutation({
    mutationFn: async (id: number) =>
      adminApi.DELETE("/api/admin/product-classes/{class_id}", {
        params: { path: { class_id: id } },
      }),
    onSuccess: refresh,
  }).mutateAsync;

  const removeMany = useMutation({
    mutationFn: async (ids: number[]) =>
      (await adminApi.POST("/api/admin/product-classes/bulk/delete", { body: { ids } }))
        .data as components["schemas"]["BulkReferenceDeleteResult"][],
    onSuccess: refresh,
  }).mutateAsync;
  const batch = useReferenceBatch({
    search: paging.search,
    rows: data,
    noun: "sınıf",
    moves: can(me, "manage_product_classes")
      ? [
          {
            label: "Sil",
            done: "silindi",
            question: (count) => `${count} sınıf kalıcı olarak silinsin mi?`,
            run: removeMany,
          },
        ]
      : [],
  });

  return (
    <ReferenceScreen
      {...paging}
      {...batch}
      title="Ürün sınıfları"
      singular="sınıf"
      rows={data}
      canManage={can(me, "manage_product_classes")}
      columns={[
        { header: "Sınıf", cell: (r) => r.name },
        {
          header: "Seçenekler",
          cell: (r) => (r.options.length ? r.options.map((o) => o.name).join(" · ") : "Yok"),
        },
        { header: "KDV", cell: (r) => `%${Number(r.default_kdv_rate)}` },
        { header: "Hijyenik", cell: (r) => (r.is_hygiene ? "Evet" : "Hayır") },
        { header: "Desi", cell: (r) => r.default_desi },
        { header: "Ürün", cell: (r) => r.product_count ?? 0 },
      ]}
      fields={[
        { name: "name", label: "Ad" },
        {
          name: "options",
          label: "Seçenekler",
          kind: "custom",
          hint: "Varyantlar bu seçeneklerin değerlerinden oluşur. En fazla üç; sırası değerlerin sırasıdır.",
          render: (bound, disabled) => (
            <ClassOptionsField bound={bound} options={allOptions} disabled={disabled} />
          ),
        },
        {
          name: "default_kdv_rate",
          label: "KDV oranı (%)",
          hint: "Yeni ürünler bu oranı kullanır; mevcut ürünler eski oranında kalır.",
        },
        {
          name: "is_hygiene",
          label: "Hijyenik ürün",
          kind: "select",
          hint: "Açıldıktan sonra iade edilemez.",
          options: [
            { value: "false", label: "Hayır" },
            { value: "true", label: "Evet (iade edilemez)" },
          ],
        },
        { name: "default_desi", label: "Varsayılan desi" },
        {
          name: "default_gender",
          label: "Varsayılan cinsiyet",
          kind: "select",
          hint: "Kendi seçimi olmayan ürünler bunu kullanır.",
          options: [{ value: "", label: "Belirtilmedi" }, ...GENDER_OPTIONS],
        },
        {
          name: "default_age_group",
          label: "Varsayılan yaş grubu",
          kind: "select",
          hint: "Kendi seçimi olmayan ürünler bunu kullanır.",
          options: [{ value: "", label: "Belirtilmedi" }, ...AGE_GROUP_OPTIONS],
        },
      ]}
      schema={classFormSchema as z.ZodType<Record<string, string>, Record<string, string>>}
      defaults={(r) => ({
        name: r?.name ?? "",
        options: JSON.stringify(r ? picksOf(r.options) : []),
        default_kdv_rate: r ? String(Number(r.default_kdv_rate)) : "20",
        is_hygiene: String(r?.is_hygiene ?? false),
        default_desi: String(r?.default_desi ?? 1),
        default_gender: r?.default_gender ?? "",
        default_age_group: r?.default_age_group ?? "",
      })}
      save={(values, row) => save({ values: values as ProductClassForm, row })}
      rowActions={(r) => {
        const params = { classId: String(r.id) };
        return [
          {
            label: "Özellikler",
            onSelect: () => navigate({ to: "/admin/product-classes/$classId", params }),
          },
          ...(hasSizeOption(r.options)
            ? [
                {
                  label: "Beden tablosu",
                  onSelect: () =>
                    navigate({ to: "/admin/product-classes/$classId/size-guide", params }),
                },
              ]
            : []),
        ];
      }}
      lockedFields={classLocks}
      canDelete={can(me, "manage_product_classes")}
      remove={{
        touches: (r) => (r.product_count ? [`${r.product_count} ürün`] : []),
        run: (r) => remove(r.id),
      }}
    />
  );
}
