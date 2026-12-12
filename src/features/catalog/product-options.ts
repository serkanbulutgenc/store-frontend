/** Pure rules of the product page that do not depend on the Options: stock label and button. */

export type OptVariant = {
  id: number;
  in_stock: boolean;
  remaining: number | null;
};

export function canAddToBasket(variant: OptVariant | undefined): boolean {
  return variant?.in_stock === true;
}

export function stockLabel(variant: OptVariant | undefined): string | null {
  if (!variant) return null;
  if (!variant.in_stock) return "Tükendi";
  return variant.remaining !== null ? `Son ${variant.remaining} adet` : null;
}

/** The Variant of a Single-Variant Product, which leaves the customer nothing to choose. */
export function singleVariant<T extends OptVariant>(variants: T[]): T | undefined {
  return variants.length === 1 ? variants[0] : undefined;
}

/** What the add-to-basket button says for the current selection. */
export function addLabel(
  variant: OptVariant | undefined,
  missingOption?: { name: string },
  soldOut = false,
): string {
  if (soldOut || (variant && !variant.in_stock)) return "Tükendi";
  return missingOption ? `${missingOption.name} seçin` : "Sepete ekle";
}
