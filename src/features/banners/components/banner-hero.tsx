import { NavButton } from "@/features/catalog/components/product-rail";
import { PauseButton, SlideThumbnails, useSlider } from "@/features/catalog/components/slider";
import { MAX_SLIDES } from "@/features/homepage/limits";
import type { PictureBanner } from "../queries";
import { BannerLink, PictureBannerImage } from "./picture-banner";

const smallest = (b: PictureBanner) => [...b.image].sort((x, y) => x.width - y.width)[0]?.url;

/** The home hero: a large carousel of Banners with arrows, a pause button and the Banners'
 * pictures in a row underneath. It rotates on its own, pauses on hover and focus, and does not
 * move at all under reduced motion. */
export function BannerHero({ banners }: { banners: PictureBanner[] }) {
  const { ref, api, index, reduced, paused, togglePause, holdOnFocus } = useSlider();
  const slides = banners.slice(0, MAX_SLIDES);
  if (slides.length === 0) return null;
  const many = slides.length > 1;
  return (
    <section
      aria-label="Öne çıkan kampanyalar"
      aria-roledescription="carousel"
      {...holdOnFocus}
      className="w-full"
    >
      <div className="relative bg-muted">
        <div ref={ref} className="overflow-hidden">
          <ul className="flex touch-pan-y">
            {slides.map((b, n) => (
              <li
                key={b.id}
                aria-roledescription="slide"
                aria-label={`${n + 1} / ${slides.length}`}
                className="min-w-0 shrink-0 basis-full"
              >
                <BannerLink link={b.link}>
                  <PictureBannerImage
                    banner={b}
                    eager={n === 0}
                    className="aspect-[3/2] md:aspect-[16/7] md:max-h-[45rem]"
                  />
                </BannerLink>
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
          slides={slides.map((b, n) => ({
            key: b.id,
            label: `${n + 1}. görsele git`,
            picture: <img src={smallest(b)} alt="" className="size-full bg-muted object-cover" />,
          }))}
        />
      )}
    </section>
  );
}
