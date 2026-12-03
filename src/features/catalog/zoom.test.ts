import { describe, expect, it } from "vitest";
import { clampPan, maxZoom } from "./zoom";

describe("maxZoom", () => {
  it("goes up to the file's own width, at most 3×, and is off under 1.3×", () => {
    expect(maxZoom(1600, 800)).toBe(2);
    expect(maxZoom(1600, 390)).toBe(3);
    expect(maxZoom(1300, 1000)).toBe(1.3);
    expect(maxZoom(1299, 1000)).toBe(1);
    expect(maxZoom(1600, 0)).toBe(1); // not measured yet
  });
});

describe("clampPan", () => {
  const box = { width: 1000, height: 800 };
  const photo = { width: 600, height: 800 };

  it("stops at the Photo's edges and stays centred where it is narrower than the view", () => {
    expect(clampPan({ x: 999, y: -999 }, 2, photo, box)).toEqual({ x: 100, y: -400 });
    expect(clampPan({ x: 50, y: 50 }, 1.5, photo, box)).toEqual({ x: 0, y: 50 });
  });
});
