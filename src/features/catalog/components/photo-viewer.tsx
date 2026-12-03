import useEmblaCarousel from "embla-carousel-react";
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/features/banners/rotation";
import { cn } from "@/lib/utils";
import type { ProductDetail } from "../queries";
import { ProductImage } from "./product-image";
import { useZoom } from "./use-zoom";

type Photo = ProductDetail["photos"][number];

const controlClass =
  "grid size-10 place-items-center rounded-full bg-background/90 text-foreground shadow focus-visible:outline-2 focus-visible:outline-ring";

const widest = (photo: Photo | undefined) =>
  Math.max(0, ...(photo?.sizes ?? []).map((s) => s.width));

/** The whole Photo, uncropped. */
function WholePhoto({
  photo,
  eager,
  zoom,
  onLoad,
}: {
  photo: Photo;
  eager: boolean;
  zoom?: { x: number; y: number; scale: number };
  onLoad?: () => void;
}) {
  const sorted = [...photo.sizes].sort((a, b) => a.width - b.width);
  return (
    <img
      src={sorted.at(-1)?.url}
      srcSet={sorted.map((s) => `${s.url} ${s.width}w`).join(", ")}
      // Zoomed, the browser must fetch the largest file.
      sizes={zoom && zoom.scale > 1 ? `${widest(photo)}px` : "100vw"}
      onLoad={onLoad}
      draggable={false}
      style={{ transform: zoom && `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})` }}
      alt={photo.alt}
      loading={eager ? "eager" : "lazy"}
      className="size-full object-contain"
    />
  );
}

/**
 * Full-screen view of the product page's Photos, on the native modal <dialog>. Mount it to open it;
 * the parent owns which Photo is showing and what closing means.
 */
export function PhotoViewer({
  photos,
  index,
  onIndexChange,
  onClose,
}: {
  photos: Photo[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closer = useRef<HTMLButtonElement>(null);
  // A Photo with nothing to zoom takes the button away; do not let focus go with it.
  const keepFocus = useCallback((button: HTMLButtonElement) => {
    return () => {
      if (document.activeElement === button) closer.current?.focus();
    };
  }, []);
  const many = photos.length > 1;
  const { surface, zoom, max, zoomed, holds, pinched, toggle, measure, handlers } = useZoom(
    index,
    widest(photos[index]),
  );
  // Read once: new options would restart the carousel.
  const [options] = useState(() => ({
    loop: true,
    startIndex: index,
    watchDrag: () => many && !holds.current,
    duration: prefersReducedMotion() ? 1 : 25,
  }));
  const [slides, api] = useEmblaCarousel(options);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  const shown = useRef(index);
  shown.current = index;

  // A swipe moves the carousel first; the buttons, strip and keys move it from here.
  useEffect(() => {
    if (!api) return;
    const on = () => {
      // The first finger of a pinch had already started a swipe: put it back.
      if (pinched.current && api.selectedScrollSnap() !== shown.current)
        return api.scrollTo(shown.current, true);
      onIndexChange(api.selectedScrollSnap());
    };
    api.on("select", on);
    return () => {
      api.off("select", on);
    };
  }, [api, onIndexChange, pinched]);
  useEffect(() => {
    if (api && api.selectedScrollSnap() !== index) api.scrollTo(index, prefersReducedMotion());
  }, [api, index]);

  const step = (by: number) => onIndexChange((index + by + photos.length) % photos.length);

  // On the document: a click on the Photo leaves focus on the page, and the rest of it is inert.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!many || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
      e.preventDefault();
      onIndexChange((index + (e.key === "ArrowRight" ? 1 : -1) + photos.length) % photos.length);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [many, index, photos.length, onIndexChange]);

  return (
    <dialog
      ref={dialog}
      aria-label="Fotoğraf görüntüleyici"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // A browser may close a dialog without a cancelable "cancel" (a repeated Esc).
      onClose={onClose}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-background p-0 text-foreground"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between p-3">
          <p role="status" className="text-sm text-muted-foreground">
            {index + 1} / {photos.length}
          </p>
          <div className="flex gap-2">
            {max > 1 && (
              <button
                ref={keepFocus}
                type="button"
                onClick={toggle}
                aria-label={zoomed ? "Uzaklaştır" : "Yakınlaştır"}
                className={controlClass}
              >
                {zoomed ? (
                  <ZoomOut className="size-5" aria-hidden="true" />
                ) : (
                  <ZoomIn className="size-5" aria-hidden="true" />
                )}
              </button>
            )}
            <button
              ref={closer}
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className={controlClass}
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="relative min-h-0 flex-1">
          <div ref={slides} className="h-full overflow-hidden">
            <div className="flex h-full touch-pan-y">
              {photos.map((p, i) => (
                <div
                  key={p.id}
                  ref={i === index ? surface : undefined}
                  className={cn(
                    "h-full min-w-0 shrink-0 basis-full overflow-hidden",
                    i === index && max > 1 && "touch-none",
                    i === index && max > 1 && (zoomed ? "cursor-zoom-out" : "cursor-zoom-in"),
                  )}
                  inert={i !== index}
                  {...(i === index ? handlers : {})}
                >
                  <WholePhoto
                    photo={p}
                    eager={i === index}
                    zoom={i === index ? zoom : undefined}
                    onLoad={i === index ? measure : undefined}
                  />
                </div>
              ))}
            </div>
          </div>
          {many && (
            <>
              <button
                type="button"
                onClick={() => step(-1)}
                aria-label="Önceki fotoğraf"
                className={cn(controlClass, "absolute top-1/2 left-3 -translate-y-1/2")}
              >
                <ChevronLeft className="size-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => step(1)}
                aria-label="Sonraki fotoğraf"
                className={cn(controlClass, "absolute top-1/2 right-3 -translate-y-1/2")}
              >
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
        {many && (
          <ul
            aria-label="Tüm fotoğraflar"
            className="flex justify-center-safe gap-2 overflow-x-auto p-3"
          >
            {photos.map((p, i) => (
              <li key={p.id} className="w-14 shrink-0">
                <button
                  type="button"
                  onClick={() => onIndexChange(i)}
                  aria-label={`Fotoğraf ${i + 1}`}
                  aria-current={i === index}
                  className={cn(
                    "block w-full overflow-hidden rounded-md border-2 focus-visible:outline-2 focus-visible:outline-ring",
                    i === index ? "border-primary" : "border-transparent",
                  )}
                >
                  <ProductImage image={p} sizes="100px" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </dialog>
  );
}
