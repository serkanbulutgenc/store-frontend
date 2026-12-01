import { useEffect, useRef } from "react";

/** Closes whichever popover is open now. */
let closeOpen: (() => void) | null = null;

/**
 * Keeps one hover popover open at a time: showing one closes the other. Without it the
 * keyboard can hold one open while the mouse opens a second on top of it.
 */
export function useOnlyPopover(shown: boolean, close: () => void) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!shown) return;
    const mine = () => latest.current();
    closeOpen?.();
    closeOpen = mine;
    return () => {
      if (closeOpen === mine) closeOpen = null;
    };
  }, [shown]);
}
