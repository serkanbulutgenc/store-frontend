// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HoverZoom } from "./hover-zoom";

const photo = (...widths: number[]) => ({
  alt: "Elbise",
  sizes: widths.map((width) => ({ width, url: `/media/p-${width}.webp` })),
});

// The frame is 600×800 and so is the crop; a square Photo covers it 800 wide.
const natural = { width: 1200, height: 1600 };
beforeEach(() => {
  Object.assign(natural, { width: 1200, height: 1600 });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
    left: 100,
    top: 50,
    width: 600,
    height: 800,
  } as DOMRect);
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockImplementation(
    () => natural.width,
  );
  vi.spyOn(HTMLImageElement.prototype, "naturalHeight", "get").mockImplementation(
    () => natural.height,
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const show = (image = photo(400, 800, 1600)) => render(<HoverZoom image={image} sizes="50vw" />);
const img = () => screen.getByRole("img") as HTMLImageElement;
const enlarged = () => img().parentElement as HTMLElement;
const move = (x: number, y: number, pointerType = "mouse") =>
  fireEvent.pointerMove(img(), { clientX: x, clientY: y, pointerType });
const scale = () => Number(/scale\(([\d.]+)\)/.exec(enlarged().style.transform)?.[1] ?? 1);

describe("HoverZoom", () => {
  it("enlarges about the point under the mouse, inside its frame", () => {
    show();
    expect(scale()).toBe(1);
    move(250, 250); // a quarter across, a quarter down
    expect(scale()).toBeCloseTo(1600 / 600);
    // Scaling about the pointer keeps what is under it in place, cropped or not.
    expect(enlarged().style.transformOrigin).toBe("25% 25%");
    expect(enlarged().parentElement?.className).toContain("overflow-hidden");
    move(700, 850);
    expect(enlarged().style.transformOrigin).toBe("100% 100%");
  });

  it("restores the Photo when the mouse leaves or presses, and ignores touch", () => {
    show();
    move(250, 250, "touch");
    expect(scale()).toBe(1);
    move(250, 250);
    fireEvent.pointerLeave(enlarged().parentElement as HTMLElement);
    expect(scale()).toBe(1);
    move(250, 250);
    fireEvent.click(img()); // the Photo viewer takes over
    expect(scale()).toBe(1);
  });

  it("asks for the large file only from the first hover, and keeps it", () => {
    show();
    expect(img().getAttribute("sizes")).toBe("50vw");
    move(250, 250);
    expect(img().getAttribute("sizes")).toBe("1600px");
    fireEvent.pointerLeave(enlarged().parentElement as HTMLElement);
    expect(img().getAttribute("sizes")).toBe("1600px");
  });

  it("is off with less than 1.3× to gain, and loads nothing larger", () => {
    show(photo(400, 700)); // 700 / 600
    move(250, 250);
    expect(scale()).toBe(1);
    expect(img().getAttribute("sizes")).toBe("50vw");
  });

  it("counts the width the crop spreads a wide Photo over", () => {
    Object.assign(natural, { width: 1000, height: 1000 }); // covers the frame 800 wide
    show(photo(1600));
    move(250, 250);
    expect(scale()).toBeCloseTo(2);
  });
});
