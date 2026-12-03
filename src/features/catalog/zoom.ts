/** Under this much to gain, enlarging a Photo only blurs it. */
const MIN_ZOOM = 1.3;
const MAX_ZOOM = 3;

/** How far a Photo may be enlarged; 1 means no Zoom. */
export function maxZoom(largestWidth: number, shownWidth: number): number {
  if (shownWidth <= 0) return 1;
  const ratio = largestWidth / shownWidth;
  return ratio < MIN_ZOOM ? 1 : Math.min(ratio, MAX_ZOOM);
}

export type Size = { width: number; height: number };
export type Point = { x: number; y: number };

/** Keeps a pan (from the centre) within the enlarged Photo, so no empty edge is pulled in. */
export function clampPan(pan: Point, scale: number, photo: Size, box: Size): Point {
  const within = (value: number, shown: number, room: number) => {
    const max = Math.max(0, (shown * scale - room) / 2);
    return Math.min(max, Math.max(-max, value)) || 0;
  };
  return {
    x: within(pan.x, photo.width, box.width),
    y: within(pan.y, photo.height, box.height),
  };
}
