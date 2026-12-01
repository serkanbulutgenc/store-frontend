import Autoplay from "embla-carousel-autoplay";
import useEmblaCarousel from "embla-carousel-react";
import { Pause, Play } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { prefersReducedMotion } from "@/features/banners/rotation";
import { cn } from "@/lib/utils";

/**
 * The state both home sliders share. The slider rotates on its own and holds still while hovered
 * or focused. Pausing removes the autoplay plugin, because the plugin would otherwise start again
 * on its own after a hover, a drag or a blur. Under reduced motion it never moves by itself.
 */
export function useSlider() {
  const autoplay = useMemo(
    () => Autoplay({ delay: 6000, stopOnInteraction: false, stopOnMouseEnter: true }),
    [],
  );
  const [reduced, setReduced] = useState(false);
  const [paused, setPaused] = useState(false);
  useEffect(() => setReduced(prefersReducedMotion()), []);
  const rotating = !reduced && !paused;
  const [ref, api] = useEmblaCarousel({ loop: true }, rotating ? [autoplay] : []);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!api) return;
    const on = () => setIndex(api.selectedScrollSnap());
    on();
    api.on("select", on);
    return () => {
      api.off("select", on);
    };
  }, [api]);
  const active = () => rotating && api?.plugins().autoplay !== undefined;
  return {
    ref,
    api,
    index,
    reduced,
    paused,
    togglePause: () => setPaused((p) => !p),
    /** Spread on the slider's outer element. */
    holdOnFocus: {
      onFocus: () => {
        if (active()) autoplay.stop();
      },
      onBlur: () => {
        if (active()) autoplay.play();
      },
    },
  };
}

/** The pause button in the bottom-right corner of the picture. */
export function PauseButton({ paused, onClick }: { paused: boolean; onClick: () => void }) {
  const Icon = paused ? Play : Pause;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={paused ? "Kaydırmayı oynat" : "Kaydırmayı duraklat"}
      className="absolute right-3 bottom-3 z-10 grid size-8 place-items-center rounded-full bg-background/90 text-foreground shadow focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Icon className="size-4" aria-hidden="true" />
    </button>
  );
}

/** The row of pictures under the slider. The pictures shrink so the row never scrolls. */
export function SlideThumbnails({
  slides,
  index,
  onPick,
}: {
  slides: { key: number; label: string; picture: ReactNode }[];
  index: number;
  onPick: (n: number) => void;
}) {
  return (
    <ul aria-label="Slaytlar" className="flex justify-center gap-1.5 p-3 sm:gap-2">
      {slides.map((slide, n) => (
        <li key={slide.key} className="min-w-0 max-w-24 flex-1">
          <button
            type="button"
            onClick={() => onPick(n)}
            aria-label={slide.label}
            aria-current={n === index}
            className={cn(
              "block aspect-[3/2] w-full overflow-hidden rounded-md border-2 focus-visible:outline-2 focus-visible:outline-ring",
              n === index ? "border-primary" : "border-transparent opacity-60 hover:opacity-100",
            )}
          >
            {slide.picture}
          </button>
        </li>
      ))}
    </ul>
  );
}
