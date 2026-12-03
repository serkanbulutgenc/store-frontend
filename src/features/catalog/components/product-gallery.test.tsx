// @vitest-environment jsdom
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { photosForColour } from "../product-options";
import type { ProductDetail } from "../queries";
import { ProductGallery } from "./product-gallery";

// The real carousel, noting the options it was given: jsdom has no layout to swipe.
const carousel = vi.hoisted(() => ({
  options: undefined as Record<string, unknown> | undefined,
  api: undefined as ReturnType<typeof import("embla-carousel-react").default>[1],
}));
vi.mock("embla-carousel-react", async (original) => {
  const real = await original<typeof import("embla-carousel-react")>();
  return {
    default: (options: Parameters<typeof real.default>[0]) => {
      carousel.options = options as Record<string, unknown>;
      const result = real.default(options);
      carousel.api = result[1];
      return result;
    },
  };
});

type Photo = ProductDetail["photos"][number];

const photo = (id: number, colour_id: number | null = null): Photo => ({
  id,
  colour_id,
  is_primary: false,
  alt: `Resim ${id}`,
  sizes: [400, 800, 1600].map((width) => ({ width, url: `/media/p${id}-${width}.webp` })),
});
const THREE = [photo(1), photo(2), photo(3)];

// jsdom has neither modal dialogs nor the observers the carousel watches with.
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
    this.querySelector("button")?.focus(); // as a browser does
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
  class Observer {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal("IntersectionObserver", Observer);
  vi.stubGlobal("ResizeObserver", Observer);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function show(photos: Photo[]) {
  const root = createRootRoute({ component: () => <Outlet /> });
  const page = createRoute({
    getParentRoute: () => root,
    path: "/urun/$slug",
    component: () => <ProductGallery photos={photos} fallback={null} sizes="50vw" />,
  });
  const history = createMemoryHistory({ initialEntries: ["/", "/urun/elbise"], initialIndex: 1 });
  const router = createRouter({ routeTree: root.addChildren([page]), history });
  await router.load();
  render(<RouterProvider router={router} />);
  await screen.findAllByRole("img", { name: photos[0]?.alt ?? "Fotoğraf yok" });
  return { history, user: userEvent.setup() };
}

const opener = () => screen.getByRole("button", { name: "Fotoğrafı tam ekran aç" });
const viewer = () => screen.getByRole("dialog", { name: "Fotoğraf görüntüleyici" });
const gone = () => expect(screen.queryByRole("dialog")).toBeNull();
/** The Photo the viewer says it is on. */
const shown = () => within(viewer()).getByRole("status").textContent;
const mainAlt = () => within(opener()).getByRole("img").getAttribute("alt");

describe("Photo viewer", () => {
  it("opens from the main Photo at the Photo that is showing", async () => {
    const { user } = await show(THREE);
    gone();
    await user.click(screen.getByRole("button", { name: "Fotoğraf 2" }));
    gone(); // a Thumbnail only switches the main Photo

    await user.click(opener());
    expect(shown()).toBe("2 / 3");
    // The strip repeats the Photos inside buttons; the large ones stand outside them.
    const slides = within(viewer())
      .getAllByRole("img", { name: /^Resim/ })
      .filter((img) => !img.closest("button"));
    expect(slides.map((s) => s.getAttribute("alt"))).toEqual(["Resim 1", "Resim 2", "Resim 3"]);
    expect(slides[0]?.className).toContain("object-contain");
  });

  it("moves with the arrows, the strip and the arrow keys, wrapping at both ends", async () => {
    const { user } = await show(THREE);
    await user.click(opener());
    const press = (name: string) => user.click(within(viewer()).getByRole("button", { name }));

    await press("Önceki fotoğraf");
    expect(shown()).toBe("3 / 3");
    await press("Sonraki fotoğraf");
    expect(shown()).toBe("1 / 3");
    await press("Fotoğraf 2");
    expect(shown()).toBe("2 / 3");
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(shown()).toBe("1 / 3");
    await user.keyboard("{ArrowLeft}");
    expect(shown()).toBe("3 / 3");
  });

  it.each([
    [
      "the close button",
      async () => void fireEvent.click(screen.getByRole("button", { name: "Kapat" })),
    ],
    // jsdom does not turn Esc into the dialog's "cancel" event.
    ["Esc", async () => void fireEvent(viewer(), new Event("cancel", { cancelable: true }))],
  ])("closes with %s, leaving the last Photo up and focus on it", async (_, shut) => {
    const { user, history } = await show(THREE);
    await user.click(opener());
    expect(history.length).toBe(3);
    await user.keyboard("{ArrowRight}{ArrowRight}");

    await act(shut);
    await waitFor(gone);
    expect(history.location.pathname).toBe("/urun/elbise");
    expect(history.location.state).not.toHaveProperty("photoViewer");
    expect(mainAlt()).toBe("Resim 3");
    await waitFor(() => expect(document.activeElement).toBe(opener()));
  });

  it("closes on Back and stays on the product page", async () => {
    const { user, history } = await show(THREE);
    await user.click(opener());
    expect(history.location.pathname).toBe("/urun/elbise");

    await act(async () => history.back());
    await waitFor(gone);
    expect(history.location.pathname).toBe("/urun/elbise");
    expect(opener()).toBeTruthy();
  });

  it("steps back only once when closed twice in a row", async () => {
    const { user, history } = await show(THREE);
    await user.click(opener());
    await act(async () => {
      const dialog = viewer();
      fireEvent(dialog, new Event("cancel", { cancelable: true }));
      fireEvent(dialog, new Event("close"));
    });
    await waitFor(gone);
    expect(history.location.pathname).toBe("/urun/elbise");
  });

  it("has no strip and no arrows for a single Photo", async () => {
    const { user } = await show([photo(1)]);
    await user.click(opener());
    expect(within(viewer()).queryByRole("list")).toBeNull();
    expect(
      within(viewer())
        .getAllByRole("button")
        .map((b) => b.getAttribute("aria-label")),
    ).toEqual(["Kapat"]);
  });

  it("does not open from the no-photo placeholder", async () => {
    await show([]);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("loads nothing for the viewer until it opens", async () => {
    await show(THREE);
    // Only the main Photo and its three Thumbnails.
    expect(document.querySelectorAll("img")).toHaveLength(4);
    expect(document.querySelector('img[sizes="100vw"]')).toBeNull();
  });

  it("lists only the selected Colour's Photos, or the shared ones when it has none", async () => {
    const all = [photo(1, 10), photo(2, 20), photo(3, 20), photo(4)];
    const listed = async (colourId: number) => {
      const { user } = await show(photosForColour(all, colourId));
      await user.click(opener());
      const alts = within(viewer())
        .getAllByRole("img")
        .filter((img) => !img.closest("button"))
        .map((img) => img.getAttribute("alt"));
      cleanup();
      return alts;
    };
    expect(await listed(20)).toEqual(["Resim 2", "Resim 3"]);
    expect(await listed(30)).toEqual(["Resim 4"]);
  });

  it("stays closed on Forward, and opens and closes again afterwards", async () => {
    const { user, history } = await show(THREE);
    await user.click(opener());
    await user.click(within(viewer()).getByRole("button", { name: "Kapat" }));
    await waitFor(gone);

    await act(async () => history.forward());
    gone();
    await act(async () => history.back());
    await user.click(opener());
    await user.click(within(viewer()).getByRole("button", { name: "Kapat" }));
    await waitFor(gone);
  });

  it("answers the arrow keys when focus has left the viewer's controls", async () => {
    const { user } = await show(THREE);
    await user.click(opener());
    act(() => (document.activeElement as HTMLElement).blur()); // a click on the Photo
    await user.keyboard("{ArrowRight}");
    expect(shown()).toBe("2 / 3");
  });
});

describe("Zoom in the Photo viewer", () => {
  // The view is 800×1000 and the Photos 3:4, so a Photo shows 750 wide: 1600 / 750 to gain.
  const view = { width: 800, height: 1000 };
  const FULL = 1600 / 750;

  beforeEach(() => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      () => ({ left: 0, top: 0, ...view }) as DOMRect,
    );
    vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(1200);
    vi.spyOn(HTMLImageElement.prototype, "naturalHeight", "get").mockReturnValue(1600);
  });
  afterEach(() => vi.restoreAllMocks());

  /** The large Photo that is showing. */
  const large = () =>
    within(viewer())
      .getAllByRole("img")
      .filter((img) => !img.closest("button") && !img.closest("[inert]"))[0] as HTMLElement;
  const scale = () => Number(/scale\(([\d.]+)\)/.exec(large().style.transform)?.[1] ?? 1);
  const pan = () =>
    /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/
      .exec(large().style.transform)
      ?.slice(1)
      .map(Number) ?? [0, 0];

  const pointer = (
    type: "pointerDown" | "pointerMove" | "pointerUp",
    x: number,
    y: number,
    { pointerType = "mouse", pointerId = 1 } = {},
  ) => fireEvent[type](large(), { clientX: x, clientY: y, pointerType, pointerId, button: 0 });
  const click = (x = 400, y = 500) => {
    pointer("pointerDown", x, y);
    pointer("pointerUp", x, y);
  };

  async function openViewer(photos = THREE) {
    const shown = await show(photos);
    await shown.user.click(opener());
    fireEvent.load(large());
    return shown;
  }

  it("zooms in on a mouse click and out on the next, but not on a drag", async () => {
    await openViewer();
    expect(scale()).toBe(1);
    click();
    expect(scale()).toBeCloseTo(FULL);
    click();
    expect(scale()).toBe(1);
    pointer("pointerDown", 600, 500);
    pointer("pointerUp", 300, 500); // a swipe
    expect(scale()).toBe(1);
  });

  it("pans with the mouse: the edge of the view shows the edge of the Photo", async () => {
    await openViewer();
    click(); // at the centre
    expect(pan()).toEqual([0, 0]);
    pointer("pointerMove", 800, 1000);
    expect(pan()[0]).toBeCloseTo(-(750 * FULL - 800) / 2);
    expect(pan()[1]).toBeCloseTo(-(1000 * FULL - 1000) / 2);
    pointer("pointerMove", 0, 0);
    expect(pan()[0]).toBeCloseTo((750 * FULL - 800) / 2);
  });

  it("does not zoom a Photo with less than 1.3× to gain, and loads no larger file for it", async () => {
    const small = { ...photo(1), sizes: [{ width: 900, url: "/media/small.webp" }] }; // 1.2×
    await openViewer([small]);
    click();
    expect(scale()).toBe(1);
    expect(large().getAttribute("sizes")).toBe("100vw");
  });

  it("resets on another Photo, on reopening and when the window changes size", async () => {
    const { user } = await openViewer();
    click();
    await user.keyboard("{ArrowRight}");
    expect(scale()).toBe(1);
    await user.keyboard("{ArrowLeft}");
    expect(scale()).toBe(1);

    click();
    await user.click(within(viewer()).getByRole("button", { name: "Kapat" }));
    await waitFor(gone);
    await user.click(opener());
    expect(scale()).toBe(1);

    fireEvent.load(large());
    click();
    expect(scale()).toBeGreaterThan(1);
    act(() => void window.dispatchEvent(new Event("resize")));
    expect(scale()).toBe(1);
  });

  it("has a button for the keyboard, only where there is something to zoom", async () => {
    const small = { ...photo(2), sizes: [{ width: 900, url: "/media/small.webp" }] };
    const { user } = await openViewer([photo(1), small]);
    await user.click(within(viewer()).getByRole("button", { name: "Yakınlaştır" }));
    expect(scale()).toBeCloseTo(FULL);
    await user.click(within(viewer()).getByRole("button", { name: "Uzaklaştır" }));
    expect(scale()).toBe(1);
    await user.keyboard("{ArrowRight}");
    expect(within(viewer()).queryByRole("button", { name: "Yakınlaştır" })).toBeNull();
  });

  const finger = (pointerId = 1) => ({ pointerType: "touch", pointerId });
  const tap = (x: number, y: number) => {
    pointer("pointerDown", x, y, finger());
    pointer("pointerUp", x, y, finger());
  };

  it("zooms on a double-tap, at the tapped spot, and back on the next; one tap does nothing", async () => {
    await openViewer();
    tap(500, 600);
    expect(scale()).toBe(1);
    tap(500, 600);
    expect(scale()).toBeCloseTo(FULL);
    // The tapped spot, 100px right of and below the centre, has not moved.
    expect(pan()[0]).toBeCloseTo(100 * (1 - FULL));
    expect(pan()[1]).toBeCloseTo(100 * (1 - FULL));
    tap(500, 600);
    tap(500, 600);
    expect(scale()).toBe(1);
  });

  it("follows a pinch between 1× and the limit", async () => {
    await openViewer();
    pointer("pointerDown", 350, 500, finger(1));
    pointer("pointerDown", 450, 500, finger(2));
    pointer("pointerMove", 500, 500, finger(2)); // 100px apart, now 150
    expect(scale()).toBeCloseTo(1.5);
    pointer("pointerMove", 750, 500, finger(2)); // 4×
    expect(scale()).toBeCloseTo(FULL);
    pointer("pointerMove", 360, 500, finger(2));
    expect(scale()).toBe(1);
    pointer("pointerUp", 360, 500, finger(2));
    pointer("pointerUp", 350, 500, finger(1));
    expect(scale()).toBe(1);
  });

  it("pans under a dragging finger, and the carousel may not swipe meanwhile", async () => {
    await openViewer();
    const maySwipe = () => (carousel.options as { watchDrag: () => boolean }).watchDrag();
    expect(maySwipe()).toBe(true);
    tap(400, 500);
    tap(400, 500);
    expect(maySwipe()).toBe(false);
    pointer("pointerDown", 400, 500, finger());
    pointer("pointerMove", 350, 470, finger());
    pointer("pointerMove", 300, 440, finger());
    expect(pan()).toEqual([-100, -60]);
    pointer("pointerUp", 300, 440, finger());
    expect(shown()).toBe("1 / 3");
    expect(scale()).toBeCloseTo(FULL);
  });

  it("stays on the Photo when a pinch also nudged the carousel", async () => {
    await openViewer();
    pointer("pointerDown", 350, 500, finger(1));
    pointer("pointerDown", 450, 500, finger(2));
    pointer("pointerUp", 450, 500, finger(2));
    pointer("pointerUp", 350, 500, finger(1));
    // jsdom cannot swipe, so say what the carousel would after one.
    const api = carousel.api as NonNullable<typeof carousel.api>;
    vi.spyOn(api, "selectedScrollSnap").mockReturnValue(1);
    act(() => void api.emit("select"));
    expect(shown()).toBe("1 / 3");
  });

  it("keeps focus in the viewer when the Zoom button goes away under it", async () => {
    const small = { ...photo(2), sizes: [{ width: 900, url: "/media/small.webp" }] };
    const { user } = await openViewer([photo(1), small]);
    within(viewer()).getByRole("button", { name: "Yakınlaştır" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Kapat");
  });
});
