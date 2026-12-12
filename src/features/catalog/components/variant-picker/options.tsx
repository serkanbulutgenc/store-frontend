import { Minus, Plus, ShieldAlert } from "lucide-react";
import { Fragment } from "react";
import { cn } from "@/lib/utils";
import type { OfferedValue, PickOption } from "../../option-picks";
import type { ProductDetail } from "../../queries";
import { SizePickerExtras } from "../size-guide";
import type { useVariantPick } from "./use-variant-pick";

/** The most one add-to-basket can ask for; the basket itself enforces real stock. */
const MAX_QTY = 10;

type Offered = OfferedValue[];

/**
 * One Option's picker. A colour-meaning Option shows swatches (its values' hex codes), any other
 * a row of text chips; an Option with a single possible value is shown as text, already chosen.
 * A sold-out value stays choosable, struck through, so the Shopper can ask for a Stock alert on it.
 */
export function OptionPicker({
  option,
  offered,
  valueId,
  onSelect,
}: {
  option: PickOption;
  offered: Offered;
  valueId: number | null;
  onSelect: (valueId: number) => void;
}) {
  if (offered.length === 0) return null;
  const picked = offered.find((v) => v.id === valueId);
  const named = (v: OfferedValue) => (v.soldOut ? `${v.name} (tükendi)` : v.name);
  const only = offered.length === 1 ? offered[0] : undefined;
  if (only)
    return (
      <p>
        <span className="font-medium">{option.name}:</span> {named(only)}
      </p>
    );
  const swatches = option.meaning === "colour" && offered.every((v) => v.hex_code);
  return (
    <fieldset className="border-0 p-0">
      <legend className="mb-2 font-medium">
        {option.name}
        {picked ? `: ${named(picked)}` : ""}
      </legend>
      <div className="flex flex-wrap gap-2">
        {offered.map((v) =>
          swatches ? (
            <button
              key={v.id}
              type="button"
              title={named(v)}
              aria-label={named(v)}
              aria-pressed={v.id === valueId}
              onClick={() => onSelect(v.id)}
              className={cn(
                "relative size-9 rounded-full border-2 outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring",
                v.id === valueId ? "border-primary ring-2 ring-primary/30" : "border-border",
              )}
              style={{ backgroundColor: v.hex_code ?? undefined }}
            >
              {/* A sold-out colour keeps its true hue: only a line crosses it, edged so that it
                  shows on a dark one too. */}
              {v.soldOut && (
                <span
                  data-crossed-out
                  aria-hidden="true"
                  className="absolute inset-0 grid place-items-center"
                >
                  <span className="h-0.5 w-9 -rotate-45 bg-foreground ring-1 ring-background" />
                </span>
              )}
            </button>
          ) : (
            <button
              key={v.id}
              type="button"
              aria-pressed={v.id === valueId}
              onClick={() => onSelect(v.id)}
              className={cn(
                "min-w-11 rounded-md border px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                v.id === valueId
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card",
                v.soldOut && "line-through",
                // Muted only on the light chip: on the picked, dark one it cannot be read.
                v.soldOut && v.id !== valueId && "text-muted-foreground",
              )}
            >
              {v.name}
              {v.soldOut && <span className="sr-only"> (tükendi)</span>}
            </button>
          ),
        )}
      </div>
    </fieldset>
  );
}

/** Every Option's picker in the class's order, with the Size guide and Fit note under the size one. */
export function OptionPickers({
  product,
  pick,
}: {
  product: ProductDetail;
  pick: ReturnType<typeof useVariantPick>;
}) {
  return (
    <>
      {pick.options.map((option, i) => (
        <Fragment key={option.id}>
          <OptionPicker
            option={option}
            offered={pick.offered[i] ?? []}
            valueId={pick.picks[option.id] ?? null}
            onSelect={(valueId) => pick.select(i, valueId)}
          />
          {option.meaning === "size" && <SizePickerExtras product={product} />}
        </Fragment>
      ))}
    </>
  );
}

export function QuantityStepper({
  quantity,
  onChange,
}: {
  quantity: number;
  onChange: (quantity: number) => void;
}) {
  return (
    <fieldset className="m-0 inline-flex h-12 shrink-0 items-center rounded-md border border-border bg-card p-0">
      <legend className="sr-only">Adet</legend>
      <button
        type="button"
        aria-label="Adedi azalt"
        disabled={quantity <= 1}
        onClick={() => onChange(quantity - 1)}
        className="grid h-full w-11 place-items-center rounded-l-md hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40"
      >
        <Minus className="size-4" aria-hidden="true" />
      </button>
      <output aria-live="polite" className="min-w-8 text-center font-medium">
        {quantity}
      </output>
      <button
        type="button"
        aria-label="Adedi artır"
        disabled={quantity >= MAX_QTY}
        onClick={() => onChange(quantity + 1)}
        className="grid h-full w-11 place-items-center rounded-r-md hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-40"
      >
        <Plus className="size-4" aria-hidden="true" />
      </button>
    </fieldset>
  );
}

export function HygieneNotice() {
  return (
    <p className="flex items-start gap-2 rounded-md border border-border px-3 py-2 text-sm">
      <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      Hijyen nedeniyle bu ürün, ambalajı açıldıktan sonra iade edilemez.
    </p>
  );
}
