import useEmblaCarousel from "embla-carousel-react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/features/banners/rotation";
import { cn } from "@/lib/utils";
import type { ProductDetail } from "../queries";
import { ProductImage } from "./product-image";

type Photo = ProductDetail["photos"][number];

const controlClass =
  "grid size-10 place-items-center rounded-full bg-background/90 text-foreground shadow focus-visible:outline-2 focus-visible:outline-ring";

/** The whole Photo, uncropped. */
function WholePhoto({ photo, eager }: { photo: Photo; eager: boolean }) {
  const sorted = [...photo.sizes].sort((a, b) => a.width - b.width);
  return (
    <img
      src={sorted.at(-1)?.url}
      srcSet={sorted.map((s) => `${s.url} ${s.width}w`).join(", ")}
      sizes="100vw"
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
  const many = photos.length > 1;
  // Read once: new options would restart the carousel.
  const [options] = useState(() => ({
    loop: true,
    startIndex: index,
    watchDrag: many,
    duration: prefersReducedMotion() ? 1 : 25,
  }));
  const [slides, api] = useEmblaCarousel(options);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  // A swipe moves the carousel first; the buttons, strip and keys move it from here.
  useEffect(() => {
    if (!api) return;
    const on = () => onIndexChange(api.selectedScrollSnap());
    api.on("select", on);
    return () => {
      api.off("select", on);
    };
  }, [api, onIndexChange]);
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
          <button type="button" onClick={onClose} aria-label="Kapat" className={controlClass}>
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        <div className="relative min-h-0 flex-1">
          <div ref={slides} className="h-full overflow-hidden">
            <div className="flex h-full touch-pan-y">
              {photos.map((p, i) => (
                <div key={p.id} className="h-full min-w-0 shrink-0 basis-full" inert={i !== index}>
                  <WholePhoto photo={p} eager={i === index} />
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
