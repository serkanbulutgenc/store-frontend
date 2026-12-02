import type { components } from "../../../../api/specs/openapi-admin";

export type MenuItemRow = components["schemas"]["MenuItemOut"];
export type MenuItemBody = components["schemas"]["MenuItemIn"];

/**
 * The key of the Static page an item or target points at. The API's answers still use the old
 * name, `legal_page`, beside the new `static_page`; either may be set.
 */
export const pageOf = (i: { static_page?: string | null; legal_page?: string | null }) =>
  i.static_page ?? i.legal_page ?? null;

/** The target type under its new name: "legal_page" is the old name of "static_page". */
export const currentType = (type: MenuItemBody["target_type"]): MenuItemBody["target_type"] =>
  type === "legal_page" ? "static_page" : type;

/** A saved item as the save request wants it: the Owner's own fields only. */
export function toBody(items: MenuItemRow[]): MenuItemBody[] {
  return items.map((i) => ({
    target_type: currentType(i.target_type),
    category_id: i.category_id,
    product_id: i.product_id,
    brand_id: i.brand_id,
    collection_id: i.collection_id,
    campaign_page_id: i.campaign_page_id,
    include_subcategories: i.include_subcategories,
    static_page: pageOf(i),
    builtin: i.builtin,
    url: i.url,
    label: i.label,
    is_hidden: i.is_hidden,
    children: toBody(i.children),
  }));
}

/** Where an item sits: the index at each level, from the top. `[]` is the Menu itself. */
export type ItemPath = number[];

/** Rewrite the list of items at `parent`, copying the way down so the original stays as it was. */
function atParent(
  items: MenuItemRow[],
  parent: ItemPath,
  change: (siblings: MenuItemRow[]) => MenuItemRow[],
): MenuItemRow[] {
  const [head, ...rest] = parent;
  if (head === undefined) return change(items);
  return items.map((item, i) =>
    i === head ? { ...item, children: atParent(item.children, rest, change) } : item,
  );
}

/** Add `item` as the last child of the item at `parent` (the Menu's top level for `[]`). */
export function addItem(items: MenuItemRow[], parent: ItemPath, item: MenuItemRow): MenuItemRow[] {
  return atParent(items, parent, (siblings) => [...siblings, item]);
}

/** Remove the item at `path` with its children. */
export function removeItem(items: MenuItemRow[], path: ItemPath): MenuItemRow[] {
  const parent = path.slice(0, -1);
  const index = path[path.length - 1];
  return atParent(items, parent, (siblings) => siblings.filter((_, i) => i !== index));
}

/** Change fields of the item at `path`; its children stay as they are. */
export function updateItem(
  items: MenuItemRow[],
  path: ItemPath,
  patch: Partial<Omit<MenuItemRow, "children">>,
): MenuItemRow[] {
  const parent = path.slice(0, -1);
  const index = path[path.length - 1];
  return atParent(items, parent, (siblings) =>
    siblings.map((item, i) => (i === index ? { ...item, ...patch } : item)),
  );
}

/** Hidden itself, or under a hidden parent: the Storefront leaves it out either way. */
export function isDimmed(items: MenuItemRow[], path: ItemPath): boolean {
  let level = items;
  for (const index of path) {
    const item = level[index];
    if (!item) return false;
    if (item.is_hidden) return true;
    level = item.children;
  }
  return false;
}

export type NotShownReason = NonNullable<MenuItemRow["not_shown_reason"]>;

const NOT_SHOWN_TEXT: Record<NotShownReason, string> = {
  hidden: "Gizlendi; mağazada görünmez.",
  parent_not_shown: "Üstündeki öğe görünmediği için mağazada görünmez.",
  target_not_public:
    "Hedefi herkese açık değil (gizli, taslak, arşivde, yayında değil ya da görünür ürünü yok); mağazada görünmez.",
  target_missing: "Hedefi bulunamadı; mağazada görünmez.",
};

/** Why the Storefront leaves an item out, in words for the Owner; null when it shows. */
export function notShownText(reason: MenuItemRow["not_shown_reason"] | undefined): string | null {
  return reason ? NOT_SHOWN_TEXT[reason] : null;
}

/** Whether the Owner has changed anything: compares what a save would send. */
export function isDirty(saved: MenuItemRow[], draft: MenuItemRow[]): boolean {
  return JSON.stringify(toBody(saved)) !== JSON.stringify(toBody(draft));
}

/**
 * The note for a Category item that includes its subcategories: those stop at the Menu's depth
 * limit. `depth` is the item's level (1 is the top), `subtreeDepth` how many levels of
 * subcategories the Category has. Null when none are cut off.
 */
export function cutOffNote(args: {
  depth: number;
  limit: number;
  subtreeDepth: number;
}): string | null {
  const room = args.limit - args.depth;
  if (args.subtreeDepth <= room) return null;
  if (room <= 0) return "Bu seviye menü sınırında; alt kategoriler gösterilmez.";
  return `Alt kategorilerin yalnızca ${room} seviyesi gösterilir; daha derin kategoriler menü sınırı nedeniyle dışarıda kalır.`;
}

/** How many levels of subcategories lie below a Category (0 for a leaf or an unknown id). */
export function categorySubtreeDepth(
  categories: { id: number; parent_id: number | null }[],
  id: number,
): number {
  const below = categories.filter((c) => c.parent_id === id);
  return below.length === 0
    ? 0
    : 1 + Math.max(...below.map((c) => categorySubtreeDepth(categories, c.id)));
}

/** Move the item at `path` one place up or down among its siblings; the ends stay put. */
export function moveItem(
  items: MenuItemRow[],
  path: ItemPath,
  direction: "up" | "down",
): MenuItemRow[] {
  const index = path[path.length - 1] ?? 0;
  const target = direction === "up" ? index - 1 : index + 1;
  return atParent(items, path.slice(0, -1), (siblings) => {
    if (target < 0 || target >= siblings.length) return siblings;
    const next = [...siblings];
    [next[index], next[target]] = [next[target] as MenuItemRow, next[index] as MenuItemRow];
    return next;
  });
}

/** The item at `path`, or undefined when there is none. */
export function itemAt(items: MenuItemRow[], path: ItemPath): MenuItemRow | undefined {
  let level = items;
  let found: MenuItemRow | undefined;
  for (const index of path) {
    found = level[index];
    if (!found) return undefined;
    level = found.children;
  }
  return found;
}

/** How many levels an item takes with everything below it (1 for one without children). */
export function subtreeHeight(item: MenuItemRow): number {
  return 1 + Math.max(0, ...item.children.map(subtreeHeight));
}

export type DropKind = "before" | "after" | "inside";
export type MoveTarget = { kind: DropKind; path: ItemPath };
/** Why a move is refused: onto itself, into its own subtree, or past the Menu's depth limit. */
export type MoveRefusal = "self" | "descendant" | "too-deep";
export type MoveResult = { ok: true; items: MenuItemRow[] } | { ok: false; reason: MoveRefusal };

const startsWith = (path: ItemPath, prefix: ItemPath) =>
  prefix.length <= path.length && prefix.every((v, i) => path[i] === v);

/**
 * Move the item at `from`, with its children, before, after or inside the item at `target.path`.
 * Paths refer to the tree as it is now. Refused when it would land in its own subtree or push the
 * deepest of its descendants past `limit` (3 for the Header, 2 for the Footer).
 */
export function planMove(
  items: MenuItemRow[],
  from: ItemPath,
  target: MoveTarget,
  limit: number,
): MoveResult {
  const moving = itemAt(items, from);
  if (!moving || !itemAt(items, target.path)) return { ok: false, reason: "self" };
  if (target.path.join(".") === from.join(".")) return { ok: false, reason: "self" };
  if (startsWith(target.path, from)) return { ok: false, reason: "descendant" };

  const without = removeItem(items, from);
  // Taking the item out shifts later siblings on the way to the target one place up.
  const level = from.length - 1;
  const at = [...target.path];
  if (
    at.length > level &&
    startsWith(at, from.slice(0, -1)) &&
    (at[level] ?? 0) > (from[level] ?? 0)
  )
    at[level] = (at[level] ?? 0) - 1;

  const parent = target.kind === "inside" ? at : at.slice(0, -1);
  if (parent.length + subtreeHeight(moving) > limit) return { ok: false, reason: "too-deep" };
  const last = at[at.length - 1] ?? 0;
  const index =
    target.kind === "inside"
      ? (itemAt(without, at)?.children.length ?? 0)
      : target.kind === "before"
        ? last
        : last + 1;
  return {
    ok: true,
    items: atParent(without, parent, (siblings) => [
      ...siblings.slice(0, index),
      moving,
      ...siblings.slice(index),
    ]),
  };
}

/** Where "one level in" puts the item at `path`: last child of the sibling above it. */
export function indentTarget(path: ItemPath): MoveTarget | null {
  const index = path[path.length - 1] ?? 0;
  return index === 0 ? null : { kind: "inside", path: [...path.slice(0, -1), index - 1] };
}

/** Where "one level out" puts the item at `path`: right after its parent. */
export function outdentTarget(path: ItemPath): MoveTarget | null {
  return path.length < 2 ? null : { kind: "after", path: path.slice(0, -1) };
}

/** The refusal in words for the Owner. */
export function refusalText(reason: MoveRefusal, limit: number): string {
  if (reason === "too-deep")
    return `Menü en fazla ${limit} seviye olabilir; öğe oraya, altındakilerle birlikte sığmıyor.`;
  return "Bir öğe kendi üzerine ya da kendi altındaki öğelerin içine taşınamaz.";
}
