import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { adminApi } from "@/lib/api/clients";
import { ApiError } from "@/lib/api/errors";
import { can, type Me } from "@/lib/api/me";
import { ColourField } from "../catalog/components/colour-field";
import { meaningLabel } from "../catalog/option-picks";
import { keys, type OptionOut, type OptionValueOut, optionsQuery } from "../catalog/queries";
import { ConfirmDeleteDialog } from "../components/delete-confirm";
import { apiErrorToFormErrors } from "../forms/api-errors";
import { bind, Field, FormActions, FormMessage } from "../forms/field";

const valueSchema = z.object({
  name: z.string().trim().min(1, "Ad gerekli.").max(64, "En fazla 64 karakter."),
  code: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^[A-Za-z0-9][A-Za-z0-9-]{0,15}$/.test(v),
      "1-16 harf, rakam veya tire.",
    ),
  hex_code: z
    .string()
    .trim()
    .refine((v) => v === "" || /^#[0-9a-fA-F]{6}$/.test(v), "Renk kodu #RRGGBB biçiminde olmalı."),
});

type Editing = "new" | OptionValueOut | null;

function ValueRow({
  value,
  isColour,
  manage,
  onEdit,
  onToggle,
  onDelete,
}: {
  value: OptionValueOut;
  isColour: boolean;
  manage: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: value.id,
    disabled: !manage,
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex flex-wrap items-center gap-3 rounded-md border border-border bg-card px-3 py-2 ${
        isDragging ? "relative z-10 shadow-lg" : ""
      }`}
    >
      {manage && (
        <button
          type="button"
          aria-label={`${value.name} değerini sürükle`}
          className="cursor-grab touch-none px-1 text-muted-foreground"
          {...attributes}
          {...listeners}
        >
          ⠿
        </button>
      )}
      {isColour && (
        <span
          aria-hidden
          className="size-4 rounded-sm border border-border"
          style={{ background: value.hex_code ?? "transparent" }}
        />
      )}
      <span className={value.is_active ? "font-medium" : "font-medium text-muted-foreground"}>
        {value.name}
      </span>
      <span className="font-mono text-xs text-muted-foreground">{value.code}</span>
      {!value.is_active && <span className="text-xs text-muted-foreground">Pasif</span>}
      <span className="text-xs text-muted-foreground">
        {value.variant_count} varyant
        {value.photo_count > 0 ? `, ${value.photo_count} fotoğraf` : ""}
      </span>
      {manage && (
        <span className="ml-auto flex gap-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`${value.name} düzenle`}
            onClick={onEdit}
          >
            Düzenle
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`${value.name} ${value.is_active ? "pasifleştir" : "aktifleştir"}`}
            onClick={onToggle}
          >
            {value.is_active ? "Pasifleştir" : "Aktifleştir"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`${value.name} sil`}
            onClick={onDelete}
          >
            Sil
          </Button>
        </span>
      )}
    </li>
  );
}

function ValueForm({
  option,
  value,
  onClose,
  onSave,
}: {
  option: OptionOut;
  value?: OptionValueOut;
  onClose: () => void;
  onSave: (values: z.infer<typeof valueSchema>, value?: OptionValueOut) => Promise<unknown>;
}) {
  const isColour = option.meaning === "colour";
  const codeLocked = (value?.variant_count ?? 0) > 0;
  const form = useForm({
    defaultValues: {
      name: value?.name ?? "",
      code: value?.code ?? "",
      hex_code: value?.hex_code ?? "",
    },
    validators: {
      onSubmit: valueSchema,
      onSubmitAsync: async ({ value: v }) => {
        try {
          await onSave(valueSchema.parse(v), value);
        } catch (e) {
          return apiErrorToFormErrors(e);
        }
        return undefined;
      },
    },
    onSubmit: () => {
      toast.success("Kaydedildi.");
      onClose();
    },
  });
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.Field name="name">
        {(f) => (
          <Field field={f} label="Ad">
            <Input autoFocus {...bind(f)} />
          </Field>
        )}
      </form.Field>
      <form.Field name="code">
        {(f) => (
          <Field
            field={f}
            label="Kod"
            hint={
              codeLocked
                ? "Varyantlar bu kodu SKU'larında kullanıyor; değiştirilemez."
                : "SKU'ya eklenir. Boş bırakırsanız addan üretilir."
            }
          >
            <Input {...bind(f)} disabled={codeLocked} />
          </Field>
        )}
      </form.Field>
      {isColour && (
        <form.Field name="hex_code">
          {(f) => (
            <Field field={f} label="Renk kodu" hint="Örn. #6b2d5c">
              <ColourField bound={bind(f)} />
            </Field>
          )}
        </form.Field>
      )}
      <form.Subscribe selector={(s) => s.errorMap.onSubmit}>
        {(err) => <FormMessage error={err} />}
      </form.Subscribe>
      <form.Subscribe selector={(s) => s.isSubmitting}>
        {(submitting) => <FormActions submitting={submitting} onClose={onClose} />}
      </form.Subscribe>
    </form>
  );
}

/** One Option's values: add, rename, set code and swatch, drag to order, deactivate, delete. */
export function OptionValuesScreen({ me, optionId }: { me: Me; optionId: number }) {
  const { data } = useSuspenseQuery(optionsQuery);
  const option = data.find((o) => o.id === optionId);
  const qc = useQueryClient();
  const refresh = () =>
    Promise.all([keys.refs, keys.products].map((queryKey) => qc.invalidateQueries({ queryKey })));
  const [editing, setEditing] = useState<Editing>(null);
  const [deleting, setDeleting] = useState<OptionValueOut | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const save = useMutation({
    mutationFn: async ({
      values,
      value,
    }: {
      values: z.infer<typeof valueSchema>;
      value?: OptionValueOut;
    }) => {
      if (!value) {
        return adminApi.POST("/api/admin/options/{option_id}/values", {
          params: { path: { option_id: optionId } },
          body: {
            name: values.name,
            code: values.code || null,
            hex_code: values.hex_code || null,
          },
        });
      }
      return adminApi.PATCH("/api/admin/option-values/{value_id}", {
        params: { path: { value_id: value.id } },
        body: {
          name: values.name,
          ...(value.variant_count === 0 && values.code ? { code: values.code } : {}),
          ...(option?.meaning === "colour" ? { hex_code: values.hex_code } : {}),
        },
      });
    },
    onSuccess: refresh,
  }).mutateAsync;
  const toggle = useMutation({
    mutationFn: async (v: OptionValueOut) =>
      adminApi.PATCH("/api/admin/option-values/{value_id}", {
        params: { path: { value_id: v.id } },
        body: { is_active: !v.is_active },
      }),
    onSuccess: refresh,
  }).mutateAsync;
  const remove = useMutation({
    mutationFn: async (id: number) =>
      adminApi.DELETE("/api/admin/option-values/{value_id}", {
        params: { path: { value_id: id } },
      }),
    onSuccess: refresh,
  }).mutateAsync;
  const reorder = useMutation({
    mutationFn: async (ids: number[]) =>
      adminApi.PUT("/api/admin/options/{option_id}/values/order", {
        params: { path: { option_id: optionId } },
        body: { ids },
      }),
    onSuccess: refresh,
  }).mutateAsync;
  if (!option) return <p>Seçenek bulunamadı.</p>;
  const manage = can(me, "manage_options");
  const ids = option.values.map((v) => v.id);

  async function dragged(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    const from = ids.indexOf(Number(e.active.id));
    const to = ids.indexOf(Number(e.over.id));
    try {
      await reorder(arrayMove(ids, from, to));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Beklenmeyen bir hata oluştu.");
    }
  }
  async function flip(v: OptionValueOut) {
    try {
      await toggle(v);
      toast.success(v.is_active ? "Değer pasifleştirildi." : "Değer aktifleştirildi.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Beklenmeyen bir hata oluştu.");
    }
  }
  const close = () => setEditing(null);
  return (
    <div className="space-y-3">
      <Link to="/admin/options" className="text-sm text-muted-foreground hover:underline">
        ← Seçenekler
      </Link>
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">
          {option.name}
          {option.meaning && (
            <span className="ml-2 text-sm font-normal text-muted-foreground">
              {meaningLabel(option.meaning)}
            </span>
          )}
        </h1>
        {manage && (
          <Button size="sm" onClick={() => setEditing("new")}>
            Yeni değer
          </Button>
        )}
      </div>
      {option.values.length === 0 ? (
        <p className="text-muted-foreground">Henüz değer yok.</p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={dragged}>
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            <ul className="space-y-1.5">
              {option.values.map((v) => (
                <ValueRow
                  key={v.id}
                  value={v}
                  isColour={option.meaning === "colour"}
                  manage={manage}
                  onEdit={() => setEditing(v)}
                  onToggle={() => void flip(v)}
                  onDelete={() => setDeleting(v)}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}
      <ConfirmDeleteDialog
        target={deleting && { key: deleting.id, name: deleting.name }}
        title="Değer sil"
        touches={
          deleting
            ? [
                ...(deleting.variant_count ? [`${deleting.variant_count} varyant`] : []),
                ...(deleting.photo_count ? [`${deleting.photo_count} fotoğraf`] : []),
              ]
            : []
        }
        run={() => (deleting ? remove(deleting.id) : Promise.resolve())}
        alternative={
          deleting
            ? {
                label: "Pasifleştir",
                run: () => toggle({ ...deleting, is_active: true }),
                success: "Değer pasifleştirildi.",
              }
            : undefined
        }
        onClose={() => setDeleting(null)}
      />
      <Dialog
        open={editing !== null}
        onClose={close}
        title={editing === "new" ? "Yeni değer" : "Değeri düzenle"}
      >
        {editing !== null && (
          <ValueForm
            option={option}
            value={editing === "new" ? undefined : editing}
            onClose={close}
            onSave={(values, value) => save({ values, value })}
          />
        )}
      </Dialog>
    </div>
  );
}
