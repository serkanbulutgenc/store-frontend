import { type PointerEvent, useCallback, useEffect, useRef, useState } from "react";
import { clampPan, maxZoom, type Point, type Size } from "../zoom";

type Zoom = Point & { scale: number };
const NONE: Zoom = { scale: 1, x: 0, y: 0 };
/** A pointer that travels further than this is dragging, not clicking. */
const SLOP = 10;
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_SLOP = 30;

/**
 * Zoom of the Photo that is showing. Give `surface` to the box around it, `measure` to its image's
 * load, and the handlers to the box.
 */
export function useZoom(index: number, largestWidth: number) {
  const surface = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(NONE);
  const [max, setMax] = useState(1);
  // For the carousel, which asks between renders.
  const holds = useRef(false);
  holds.current = zoom.scale > 1;
  const down = useRef<Point | null>(null);
  const tapped = useRef<(Point & { at: number }) | null>(null);
  const fingers = useRef(new Map<number, Point>());
  /** This touch has had two fingers down, until the next one starts. */
  const pinched = useRef(false);
  /** Where a pinch began: the fingers' distance and middle, and the Zoom then. */
  const pinch = useRef<{ apart: number; middle: Point; from: Zoom } | null>(null);

  /** The box and the part of it the uncropped Photo covers. */
  const sizes = useCallback((): { box: DOMRect; photo: Size } | null => {
    const el = surface.current;
    const img = el?.querySelector("img");
    if (!el || !img?.naturalWidth || !img.naturalHeight) return null;
    const box = el.getBoundingClientRect();
    const ratio = img.naturalWidth / img.naturalHeight;
    const width = Math.min(box.width, box.height * ratio);
    return { box, photo: { width, height: width / ratio } };
  }, []);

  const measure = useCallback(() => {
    const s = sizes();
    setMax(s ? maxZoom(largestWidth, s.photo.width) : 1);
  }, [sizes, largestWidth]);

  // Another Photo or another window size starts unzoomed, and is measured again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `index` names the Photo in `surface`
  useEffect(() => {
    const reset = () => {
      down.current = null;
      tapped.current = null;
      pinch.current = null;
      pinched.current = false;
      fingers.current.clear();
      setZoom(NONE);
      measure();
    };
    reset();
    window.addEventListener("resize", reset);
    return () => window.removeEventListener("resize", reset);
  }, [index, measure]);

  /** The pointer's place, from the centre of the box. */
  const place = (e: PointerEvent, box: DOMRect): Point => ({
    x: e.clientX - box.left - box.width / 2,
    y: e.clientY - box.top - box.height / 2,
  });

  /** Where a mouse at `at` looks: the edge of the box shows the edge of the Photo. */
  const follow = (at: Point, scale: number, { box, photo }: { box: DOMRect; photo: Size }) => ({
    scale,
    ...clampPan(
      {
        x: (-at.x / (box.width / 2)) * Math.max(0, (photo.width * scale - box.width) / 2),
        y: (-at.y / (box.height / 2)) * Math.max(0, (photo.height * scale - box.height) / 2),
      },
      scale,
      photo,
      box,
    ),
  });

  /** A finger zooms in on the spot it touched, which stays where it is. */
  const doubleTap = (e: PointerEvent, s: { box: DOMRect; photo: Size }) => {
    const first = tapped.current;
    const at = { x: e.clientX, y: e.clientY };
    tapped.current = { ...at, at: Date.now() };
    if (!first || Date.now() - first.at > DOUBLE_TAP_MS) return;
    if (Math.hypot(at.x - first.x, at.y - first.y) > DOUBLE_TAP_SLOP) return;
    tapped.current = null;
    if (zoom.scale > 1) return setZoom(NONE);
    const spot = place(e, s.box);
    const pan = { x: spot.x * (1 - max), y: spot.y * (1 - max) };
    setZoom({ scale: max, ...clampPan(pan, max, s.photo, s.box) });
  };

  /** The distance between the two fingers and the point halfway, from the centre. */
  const spread = (box: DOMRect) => {
    const [a, b] = [...fingers.current.values()] as [Point, Point];
    return {
      apart: Math.hypot(a.x - b.x, a.y - b.y),
      middle: {
        x: (a.x + b.x) / 2 - box.left - box.width / 2,
        y: (a.y + b.y) / 2 - box.top - box.height / 2,
      },
    };
  };

  const lift = (e: PointerEvent) => {
    fingers.current.delete(e.pointerId);
    if (fingers.current.size < 2) pinch.current = null;
  };

  const handlers = {
    onPointerDown: (e: PointerEvent) => {
      down.current = { x: e.clientX, y: e.clientY };
      if (e.pointerType === "mouse") {
        pinched.current = false;
        return;
      }
      if (fingers.current.size === 0) pinched.current = false;
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const s = sizes();
      if (fingers.current.size !== 2 || !s || max === 1) return;
      pinch.current = { ...spread(s.box), from: zoom };
      pinched.current = true;
      down.current = null; // two fingers are no tap
      tapped.current = null;
    },
    onPointerCancel: (e: PointerEvent) => {
      down.current = null;
      lift(e);
    },
    onPointerMove: (e: PointerEvent) => {
      const s = sizes();
      if (!s) return;
      if (e.pointerType === "mouse") {
        if (zoom.scale > 1) setZoom(follow(place(e, s.box), zoom.scale, s));
        return;
      }
      const before = fingers.current.get(e.pointerId);
      if (!before) return;
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const start = pinch.current;
      if (!start) {
        const last = before ?? { x: e.clientX, y: e.clientY };
        if (zoom.scale === 1 || fingers.current.size !== 1) return;
        const pan = { x: zoom.x + e.clientX - last.x, y: zoom.y + e.clientY - last.y };
        setZoom({ scale: zoom.scale, ...clampPan(pan, zoom.scale, s.photo, s.box) });
        return;
      }
      const now = spread(s.box);
      const scale = Math.min(max, Math.max(1, (start.from.scale * now.apart) / start.apart));
      // What was between the fingers stays between them.
      const grown = scale / start.from.scale;
      const pan = {
        x: now.middle.x - (start.middle.x - start.from.x) * grown,
        y: now.middle.y - (start.middle.y - start.from.y) * grown,
      };
      setZoom({ scale, ...clampPan(pan, scale, s.photo, s.box) });
    },
    onPointerUp: (e: PointerEvent) => {
      const from = down.current;
      down.current = null;
      lift(e);
      const s = sizes();
      if (!from || !s || max === 1 || e.button !== 0) return;
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > SLOP) return;
      if (e.pointerType !== "mouse") return doubleTap(e, s);
      setZoom(zoom.scale > 1 ? NONE : follow(place(e, s.box), max, s));
    },
  };

  /** From the button: enlarge the middle, or go back. */
  const toggle = () => {
    const s = sizes();
    if (s && max > 1) setZoom(zoom.scale > 1 ? NONE : { ...NONE, scale: max });
  };

  return { surface, zoom, max, zoomed: zoom.scale > 1, holds, pinched, toggle, measure, handlers };
}
