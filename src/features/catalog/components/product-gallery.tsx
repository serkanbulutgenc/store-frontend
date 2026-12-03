import { useRouter, useRouterState } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { ProductDetail } from "../queries";
import { HoverZoom } from "./hover-zoom";
import { PhotoViewer } from "./photo-viewer";
import { ProductImage } from "./product-image";

type Photo = ProductDetail["photos"][number];

declare module "@tanstack/react-router" {
  interface HistoryState {
    photoViewer?: boolean;
  }
}

/**
 * Whether the Photo viewer is open. Opening adds a history entry at the same address, so Back
 * closes the viewer and stays on the product page. A reload starts closed.
 */
function useViewerHistory() {
  const router = useRouter();
  const inEntry = useRouterState({ select: (s) => s.location.state.photoViewer === true });
  const [asked, setAsked] = useState(false);
  const closing = useRef(false);
  // Leaving the entry ends this opening, so Forward does not bring the viewer back.
  const wasInEntry = useRef(inEntry);
  useEffect(() => {
    if (wasInEntry.current && !inEntry) setAsked(false);
    wasInEntry.current = inEntry;
  }, [inEntry]);
  const show = () => {
    closing.current = false;
    setAsked(true);
    if (inEntry) return; // left over from before a reload
    void router.navigate({
      to: ".",
      search: true,
      hash: true,
      state: (s) => ({ ...s, photoViewer: true }),
      resetScroll: false,
    });
  };
  // Once only: a second step back would leave the product page.
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    router.history.back();
  };
  return { open: asked && inEntry, show, close };
}

/**
 * Main photo with a thumbnail column on its left (md and up) or a row below it (phones). The column
 * is as tall as the main photo and scrolls when there are more thumbnails than fit. One photo, no
 * thumbnails. Remount with a new `key` when the colour changes so the primary photo shows again.
 */
export function ProductGallery({
  photos,
  fallback,
  sizes,
}: {
  photos: Photo[];
  fallback: ProductDetail["image"];
  sizes: string;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const current = photos.find((p) => p.id === picked) ?? photos[0];
  const viewer = useViewerHistory();
  const opener = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !viewer.open) opener.current?.focus();
    wasOpen.current = viewer.open;
  }, [viewer.open]);
  const view = useCallback((i: number) => setPicked(photos[i]?.id ?? null), [photos]);
  if (!current) return <ProductImage image={fallback} sizes={sizes} eager />;
  const thumbs = photos.length > 1;
  return (
    <div className={cn("flex flex-col gap-3", thumbs && "md:flex-row-reverse")}>
      <div className="min-w-0 flex-1">
        <button
          ref={opener}
          type="button"
          onClick={viewer.show}
          aria-label="Fotoğrafı tam ekran aç"
          aria-haspopup="dialog"
          className="block w-full cursor-zoom-in focus-visible:outline-2 focus-visible:outline-ring"
        >
          <HoverZoom key={current.id} image={current} sizes={sizes} />
        </button>
      </div>
      {thumbs && (
        // The list is out of flow on md+ so its height follows the main photo, not the other way round.
        <div className="md:relative md:w-20 md:shrink-0">
          <ul
            className="flex gap-2 overflow-x-auto md:absolute md:inset-0 md:flex-col md:overflow-x-hidden md:overflow-y-auto"
            aria-label="Fotoğraflar"
          >
            {photos.map((p, i) => (
              <li key={p.id} className="w-16 shrink-0 md:w-full">
                <button
                  type="button"
                  onClick={() => setPicked(p.id)}
                  aria-label={`Fotoğraf ${i + 1}`}
                  aria-current={p.id === current.id}
                  className={cn(
                    "block w-full overflow-hidden rounded-md border-2",
                    p.id === current.id ? "border-primary" : "border-transparent",
                  )}
                >
                  <ProductImage image={p} sizes="100px" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {viewer.open && (
        <PhotoViewer
          photos={photos}
          index={photos.indexOf(current)}
          onIndexChange={view}
          onClose={viewer.close}
        />
      )}
    </div>
  );
}
