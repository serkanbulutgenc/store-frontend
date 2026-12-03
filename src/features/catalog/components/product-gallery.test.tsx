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
