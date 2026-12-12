import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "@tanstack/react-router";
import { ShoppingBag, Trash2 } from "lucide-react";
import { type PointerEvent, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { ProductImage } from "@/features/catalog/components/product-image";
import { formatTry } from "@/lib/format";
import { optionsText } from "@/lib/option-text";
import { useOnlyPopover } from "@/lib/use-only-popover";
import { cn } from "@/lib/utils";
import { problemText } from "../problems";
import { type Basket, type BasketLine, basketQuery, useRemoveLine } from "../queries";
import { PriceChangeNotice } from "./price-change-notice";

/** The basket page shows the same already, and checkout must not change under the Shopper. */
const NO_PREVIEW = ["/sepet", "/odeme"];

/**
 * The header's basket icon: a link that also opens the Basket preview, by mouse hover or
 * keyboard focus.
 */
export function BasketPreview() {
  const { data: basket } = useQuery(basketQuery);
  const [open, setOpen] = useState(false);
  const count = basket?.item_count ?? 0;
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLAnchorElement>(null);
  const panel = useRef<HTMLElement>(null);
  const panelId = useId();
  const pathname = useLocation({ select: (l) => l.pathname });
  const available = basket !== undefined && !NO_PREVIEW.includes(pathname);
  // Closed, not just hidden, on a page change: it must not come back by itself later.
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setOpen(false);
  }
  const shown = open && available;
  useOnlyPopover(shown, () => setOpen(false));

  useEffect(() => {
    if (!shown) return;
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Focus first: focusing the icon opens the preview, and closing must win.
      if (root.current?.contains(document.activeElement)) trigger.current?.focus();
      setOpen(false);
    };
    // Opened by keyboard there is no pointer to move away, and touch has none at all.
    const onOutsidePress = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onOutsidePress);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("pointerdown", onOutsidePress);
      document.removeEventListener("keydown", onEscape);
    };
  }, [shown]);

  // Touch has no hover: a tap or pen press only follows the link.
  const hover = (next: boolean) => (e: PointerEvent) => {
    if (e.pointerType === "mouse") setOpen(next);
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: hover and focus-out only; the link and the preview's own controls carry the actions
    <div
      ref={root}
      className="relative"
      onPointerEnter={hover(true)}
      onPointerLeave={hover(false)}
      onBlur={(e) => {
        // No related target means focus was dropped, for example by removing a line.
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <Link
        ref={trigger}
        to="/sepet"
        aria-expanded={available ? shown : undefined}
        aria-controls={shown ? panelId : undefined}
        onFocus={(e) => {
          // Not for a click or tap, which also focus the link.
          if (e.currentTarget.matches(":focus-visible")) setOpen(true);
        }}
        className="relative grid size-10 place-items-center"
        aria-label={count ? `Sepet, ${count} ürün` : "Sepet"}
      >
        <ShoppingBag className="size-5" aria-hidden="true" />
        {count > 0 && (
          <span className="absolute right-0 top-0 grid min-w-5 place-items-center rounded-sm bg-primary px-1 text-xs text-primary-foreground">
            {count}
          </span>
        )}
      </Link>
      {shown && (
        // biome-ignore lint/a11y/useKeyWithClickEvents: closes after a link, which the keyboard clicks too
        <section
          ref={panel}
          id={panelId}
          // Takes the focus when a removed line had it.
          tabIndex={-1}
          onClick={(e) => {
            if ((e.target as Element).closest("a")) setOpen(false);
          }}
          aria-label="Sepet önizlemesi"
          className="absolute right-0 top-full z-30 w-80 max-w-[calc(100vw-2rem)] rounded-md border border-border bg-card text-sm shadow-md"
        >
          <Contents basket={basket} onFocusedLineGone={() => panel.current?.focus()} />
        </section>
      )}
    </div>
  );
}

function Contents({
  basket,
  onFocusedLineGone,
}: {
  basket: Basket;
  onFocusedLineGone: () => void;
}) {
  if (basket.lines.length === 0)
    return (
      <div className="space-y-3 p-4">
        <p>Sepetiniz boş.</p>
        <Link to="/ara" className={cn(buttonVariants(), "w-full")}>
          Alışverişe başla
        </Link>
      </div>
    );

  return (
    <>
      <ul className="max-h-[min(20rem,50vh)] divide-y divide-border overflow-y-auto px-4">
        {basket.lines.map((line) => (
          <Row key={line.id} line={line} onFocusedGone={onFocusedLineGone} />
        ))}
      </ul>
      <div className="space-y-3 border-t border-border p-4">
        <p className="flex justify-between font-semibold">
          <span>Ara toplam</span>
          <span>{formatTry(basket.subtotal)}</span>
        </p>
        <Link to="/sepet" className={cn(buttonVariants(), "w-full")}>
          Sepete git
        </Link>
      </div>
    </>
  );
}

function Row({ line, onFocusedGone }: { line: BasketLine; onFocusedGone: () => void }) {
  const remove = useRemoveLine();
  const row = useRef<HTMLLIElement>(null);
  const focusedGone = useRef(onFocusedGone);
  focusedGone.current = onFocusedGone;
  // A layout effect's cleanup runs while the row is still on the page, focus and all.
  useLayoutEffect(() => {
    const node = row.current;
    return () => {
      if (node?.contains(document.activeElement)) focusedGone.current();
    };
  }, []);
  // The quantity cannot be changed here, so that warning says where it can.
  const problem =
    line.problem === "insufficient_stock"
      ? `Stokta yalnızca ${line.available} adet var. Sepete giderek adedi düşürün.`
      : problemText(line);
  const product = { to: "/urun/$slug", params: { slug: line.slug } } as const;
  return (
    <li ref={row} className="flex gap-3 py-3">
      {/* The title beside it is the link a keyboard or screen reader uses. */}
      <Link {...product} className="w-14 shrink-0" tabIndex={-1}>
        <ProductImage image={line.image} sizes="56px" className="w-full rounded-md" />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <Link {...product} className="font-medium hover:underline">
            {line.title}
          </Link>
          <button
            type="button"
            aria-label={`${line.title} ürününü kaldır`}
            // Not `disabled`, which would drop the focus while the removal is under way.
            aria-disabled={remove.isPending}
            onClick={() => {
              if (!remove.isPending) remove.mutate(line.id);
            }}
            className="grid size-7 shrink-0 place-items-center text-muted-foreground hover:text-foreground aria-disabled:opacity-40"
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </button>
        </div>
        <p className="text-muted-foreground">{optionsText(line.options)}</p>
        <div className="flex justify-between gap-3">
          <span className="text-muted-foreground">{line.quantity} adet</span>
          <span className="font-semibold">{formatTry(line.line_total)}</span>
        </div>
        <PriceChangeNotice line={line} />
        {/* Both: a failed removal must show on a line that already has a problem. */}
        {[problem, remove.error?.message].map(
          (text) =>
            text && (
              <p key={text} role="alert" className="text-red-700">
                {text}
              </p>
            ),
        )}
      </div>
    </li>
  );
}
