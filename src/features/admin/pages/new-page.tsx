import { useForm } from "@tanstack/react-form";
import { Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiErrorToFormErrors } from "../forms/api-errors";
import { bind, Field, FormMessage } from "../forms/field";
import { useCreatePage } from "./queries";
import { automaticSlug } from "./rules";
import { pageFormSchema, slugFormSchema } from "./schemas";

/** A title is all a draft needs. The address may be typed; left empty, the API makes one. */
export function NewPage() {
  const create = useCreatePage();
  const navigate = useNavigate();
  const form = useForm({
    defaultValues: { title: "", slug: "" },
    validators: {
      onSubmitAsync: async ({ value }) => {
        const title = pageFormSchema.shape.title.safeParse(value.title);
        const slug = slugFormSchema.safeParse({ slug: value.slug });
        if (!title.success || !slug.success) {
          return {
            form: "Formdaki hataları düzeltin.",
            fields: {
              title: title.success ? undefined : title.error.issues[0]?.message,
              slug: slug.success ? undefined : slug.error.issues[0]?.message,
            },
          };
        }
        try {
          const made = await create.mutateAsync({
            title: title.data,
            body: "",
            slug: slug.data.slug,
          });
          await navigate({ to: "/admin/pages/$page", params: { page: made.page } });
          return undefined;
        } catch (e) {
          return apiErrorToFormErrors(e);
        }
      },
    },
  });
  return (
    <div className="space-y-3">
      <h1 className="text-lg font-semibold">Yeni sayfa</h1>
      <form
        className="max-w-xl space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void form.handleSubmit();
        }}
      >
        <form.Field name="title">
          {(f) => (
            <Field field={f} label="Başlık">
              <Input {...bind(f)} maxLength={200} />
            </Field>
          )}
        </form.Field>
        <form.Subscribe selector={(s) => s.values.title}>
          {(title) => (
            <form.Field name="slug">
              {(f) => (
                <Field
                  field={f}
                  label="Adres"
                  hint="İsteğe bağlı. Boş bırakırsanız başlıktan yapılır; alınmışsa sonuna sayı eklenir."
                >
                  <Input {...bind(f)} placeholder={automaticSlug(title)} />
                </Field>
              )}
            </form.Field>
          )}
        </form.Subscribe>
        <form.Subscribe selector={(s) => s.errorMap.onSubmit}>
          {(err) => <FormMessage error={err} />}
        </form.Subscribe>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" size="sm" asChild>
            <Link to="/admin/pages">Vazgeç</Link>
          </Button>
          <form.Subscribe selector={(s) => s.isSubmitting}>
            {(submitting) => (
              <Button type="submit" size="sm" disabled={submitting}>
                Taslak oluştur
              </Button>
            )}
          </form.Subscribe>
        </div>
      </form>
    </div>
  );
}
