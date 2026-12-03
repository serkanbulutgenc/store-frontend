import { type ComponentProps, type PointerEvent, useState } from "react";
import { maxZoom } from "../zoom";
import { ProductImage } from "./product-image";

type Hover = { scale: number; x: number; y: number };

/**
 * The main Photo, magnified inside its own frame while a mouse is over it. Scaling about the
 * pointer keeps what is under it in place, so the crop needs no arithmetic of its own.
 * Remount with a new `key` for another Photo.
 */
export function HoverZoom({
  image,
  sizes,
  eager = false,
}: {
  image: NonNullable<ComponentProps<typeof ProductImage>["image"]>;
  sizes: string;
  eager?: boolean;
}) {
  const [hover, setHover] = useState<Hover | null>(null);
  const [wanted, setWanted] = useState(false);
  const largest = Math.max(0, ...image.sizes.map((s) => s.width));

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse") return;
    const img = e.currentTarget.querySelector("img");
    if (!img?.naturalWidth || !img.naturalHeight) return;
    const box = e.currentTarget.getBoundingClientRect();
    // The crop covers the frame, so a wider Photo is spread over more than the frame's width.
    const covered = Math.max(box.width, (box.height * img.naturalWidth) / img.naturalHeight);
    const scale = maxZoom(largest, covered);
    const percent = (at: number, size: number) => Math.min(100, Math.max(0, (at / size) * 100));
    if (scale === 1) return;
    setWanted(true);
    setHover({
      scale,
      x: percent(e.clientX - box.left, box.width),
      y: percent(e.clientY - box.top, box.height),
    });
  };

  return (
    // biome-ignore lint/a11y: a mouse-only extra; the button around it does the real work
    <span
      className="block overflow-hidden"
      onPointerMove={onPointerMove}
      onPointerLeave={() => setHover(null)}
      onClick={() => setHover(null)}
    >
      <span
        className="block"
        style={
          hover
            ? { transform: `scale(${hover.scale})`, transformOrigin: `${hover.x}% ${hover.y}%` }
            : undefined
        }
      >
        <ProductImage image={image} sizes={wanted ? `${largest}px` : sizes} eager={eager} />
      </span>
    </span>
  );
}
