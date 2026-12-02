import { Link } from "@tanstack/react-router";
import { MAX_SLIDES } from "@/features/homepage/limits";
import { formatTry } from "@/lib/format";
import type { ProductCard as Card } from "../queries";
import { NavButton } from "./product-rail";
import { PauseButton, SlideThumbnails, useSlider } from "./slider";

function Photo({ product, eager }: { product: Card; eager: boolean }) {
  const sizes = [...(product.image?.sizes ?? [])].sort((a, b) => a.width - b.width);
  const largest = sizes[sizes.length - 1];
  if (!largest) return <div role="img" aria-label="Fotoğraf yok" className="size-full bg-muted" />;
  return (
    <img
      src={largest.url}
      srcSet={sizes.map((s) => `${s.url} ${s.width}w`).join(", ")}
      sizes="(min-width: 768px) 70vw, 100vw"
      alt={product.image?.alt ?? product.title}
      loading={eager ? "eager" : "lazy"}
      draggable={false}
      className="size-full object-cover"
    />
  );
}

/** Full-width featured slider: swipe/drag, side arrows, autoplay that pauses on hover, and the
 * slides' pictures in a row underneath. */
export function HomeHero({ products }: { products: Card[] }) {
  const slides = products.slice(0, MAX_SLIDES);
  const { ref, api, index, reduced, paused, togglePause, holdOnFocus } = useSlider();
  if (slides.length === 0) return null;
  const many = slides.length > 1;
  return (
    <section
      aria-label="Öne çıkan ürünler"
      aria-roledescription="carousel"
      {...holdOnFocus}
      className="w-full"
    >
      <div className="relative bg-foreground">
        <div ref={ref} className="overflow-hidden">
          <ul className="flex touch-pan-y">
            {slides.map((p, n) => (
              <li
                key={p.id}
                aria-roledescription="slide"
                aria-label={`${n + 1} / ${slides.length}`}
                className="relative h-[26rem] min-w-0 shrink-0 basis-full md:h-[38rem]"
              >
                <Link to="/urun/$slug" params={{ slug: p.slug }} className="block size-full">
                  <Photo product={p} eager={n === 0} />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-6 pr-14 pb-8 text-white md:p-10 md:pr-16">
                    <p className="max-w-xl text-2xl font-bold md:text-4xl">{p.title}</p>
                    <p className="mt-1 text-lg">{formatTry(p.price)}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
        {many && (
          <>
            <NavButton side="prev" onClick={() => api?.scrollPrev()} className="left-3" />
            <NavButton side="next" onClick={() => api?.scrollNext()} className="right-3" />
            {!reduced && <PauseButton paused={paused} onClick={togglePause} />}
          </>
        )}
      </div>
      {many && (
        <SlideThumbnails
          index={index}
          onPick={(n) => api?.scrollTo(n)}
          slides={slides.map((p) => ({
            key: p.id,
            label: p.title,
            picture: p.image?.sizes[0] ? (
              <img src={p.image.sizes[0].url} alt="" className="size-full object-cover" />
            ) : (
              <span className="block size-full bg-muted" />
            ),
          }))}
        />
      )}
    </section>
  );
}
