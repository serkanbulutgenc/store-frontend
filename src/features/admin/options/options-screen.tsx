import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { adminApi } from "@/lib/api/clients";
import { can, type Me } from "@/lib/api/me";
import { type ListPaging, ReferenceScreen } from "../catalog/components/reference-screen";
import { MEANINGS, meaningLabel } from "../catalog/option-picks";
import { keys, optionsQuery } from "../catalog/queries";

const schema = z.object({
  name: z.string().trim().min(1, "Ad gerekli.").max(64, "En fazla 64 karakter."),
  meaning: z.string(),
});

/** The Owner's list of Options (Renk, Beden…); each opens its values. */
export function OptionsScreen({ me, ...paging }: { me: Me } & ListPaging) {
  const { data } = useSuspenseQuery(optionsQuery);
  const qc = useQueryClient();
  const navigate = useNavigate();
  // Product editors and class forms read the same list.
  const refresh = () =>
    Promise.all([keys.refs, keys.products].map((queryKey) => qc.invalidateQueries({ queryKey })));
  const save = useMutation({
    mutationFn: async ({ values, id }: { values: Record<string, string>; id?: number }) => {
      const body = { name: values.name as string, meaning: values.meaning as string };
      return id === undefined
        ? adminApi.POST("/api/admin/options", { body })
        : adminApi.PATCH("/api/admin/options/{option_id}", {
            params: { path: { option_id: id } },
            body,
          });
    },
    onSuccess: refresh,
  }).mutateAsync;
  const remove = useMutation({
    mutationFn: async (id: number) =>
      adminApi.DELETE("/api/admin/options/{option_id}", { params: { path: { option_id: id } } }),
    onSuccess: refresh,
  }).mutateAsync;
  const manage = can(me, "manage_options");
  return (
    <ReferenceScreen
      {...paging}
      title="Seçenekler"
      singular="seçenek"
      rows={data}
      canManage={manage}
      canDelete={manage}
      columns={[
        {
          header: "Seçenek",
          cell: (r) => (
            <Link
              to="/admin/options/$optionId"
              params={{ optionId: String(r.id) }}
              className="font-medium underline-offset-2 hover:underline"
            >
              {r.name}
            </Link>
          ),
        },
        { header: "Anlamı", cell: (r) => (r.meaning ? meaningLabel(r.meaning) : "—") },
        {
          header: "Değerler",
          cell: (r) => r.values.map((v) => v.name).join(", ") || "Henüz değer yok",
        },
        { header: "Sınıf", cell: (r) => r.class_count },
      ]}
      fields={[
        { name: "name", label: "Ad", hint: "Örn. Renk, Beden, Numara, Kumaş." },
        {
          name: "meaning",
          label: "Anlamı",
          kind: "select",
          hint: "Google ürün akışı, renk örnekleri ve beden tablosu anlamı okur.",
          options: MEANINGS,
        },
      ]}
      schema={schema as z.ZodType<Record<string, string>, Record<string, string>>}
      defaults={(r) => ({ name: r?.name ?? "", meaning: r?.meaning ?? "" })}
      save={(values, row) => save({ values, id: row?.id })}
      rowActions={(r) => [
        {
          label: "Değerler",
          onSelect: () =>
            navigate({ to: "/admin/options/$optionId", params: { optionId: String(r.id) } }),
        },
      ]}
      remove={{
        touches: (r) => (r.class_count ? [`${r.class_count} ürün sınıfı`] : []),
        run: (r) => remove(r.id),
      }}
    />
  );
}
