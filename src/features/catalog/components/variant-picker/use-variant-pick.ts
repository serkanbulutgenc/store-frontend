import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { useAddToBasket } from "@/features/basket/queries";
import {
  initialPicks,
  photosForPicks,
  selectValue,
  settle,
  soldOutGiven,
  valuesFor,
} from "../../option-picks";
import { canAddToBasket, stockLabel } from "../../product-options";
import { linkedValues, type ProductSearch } from "../../product-search";
import type { ProductDetail } from "../../queries";

/** Add to the basket and say so, or say why it failed. */
export function useAddWithToast() {
  const add = useAddToBasket();
  const navigate = useNavigate();

  function addVariant(variantId: number, quantity: number, onAdded?: () => void) {
    add.mutate(
      { variantId, quantity },
      {
        onSuccess: () => {
          toast.success("Ürün sepete eklendi.", {
            action: { label: "Sepete git", onClick: () => void navigate({ to: "/sepet" }) },
          });
          onAdded?.();
        },
        onError: (e) => toast.error(e.message),
      },
    );
  }

  return { pending: add.isPending, addVariant };
}

/** One choice per Option, the quantity, and adding the picked Variant. */
export function useVariantPick(product: ProductDetail, initial: ProductSearch = {}) {
  const { options, variants } = product;
  const [picks, setPicks] = useState(
    () =>
      initialPicks(options, variants, { values: linkedValues(initial), size: initial.size }).picks,
  );
  const [quantity, setQuantity] = useState(1);
  const add = useAddWithToast();

  const settled = settle(options, variants, picks);
  const { variant, missing } = settled;

  return {
    options,
    picks: settled.picks,
    /** The values each Option offers given the choices before it, sold-out ones marked. */
    offered: options.map((_, i) => valuesFor(options, variants, settled.picks, i)),
    select: (index: number, valueId: number) =>
      setPicks(selectValue(options, variants, settled.picks, index, valueId).picks),
    /** The first Option still to choose. */
    missing,
    soldOut: soldOutGiven(options, variants, settled.picks),
    variant,
    label: stockLabel(variant),
    canAdd: canAddToBasket(variant),
    photos: photosForPicks(product.photos, options, settled.picks),
    quantity,
    setQuantity,
    pending: add.pending,
    addVariant: (variantId: number, onAdded?: () => void) =>
      add.addVariant(variantId, quantity, onAdded),
  };
}
