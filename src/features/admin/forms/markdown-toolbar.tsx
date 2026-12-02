import { type KeyboardEvent, type ReactNode, useLayoutEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { type Edit, wrapSelection } from "../catalog/description-editor";

export function ToolButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}

export const bold = (e: Edit) => wrapSelection(e, "**", "kalın metin");
export const italic = (e: Edit) => wrapSelection(e, "*", "italik metin");

/** Applies text edits to a controlled textarea, keeping the selection the edit asks for, and
 * handles Ctrl+B and Ctrl+I. */
export function useTextEdits(value: string, onText: (text: string) => void) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const selectAfter = useRef<{ start: number; end: number } | null>(null);
  // The caller may hold on to `apply` across renders (an upload), so read the newest text.
  const latest = useRef(value);
  latest.current = value;

  // The textarea is controlled, so a new selection can only be set once the new text is in.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs after each text change
  useLayoutEffect(() => {
    const next = selectAfter.current;
    if (!next || !ref.current) return;
    selectAfter.current = null;
    ref.current.focus();
    ref.current.setSelectionRange(next.start, next.end);
  }, [value]);

  function apply(change: (edit: Edit) => Edit) {
    const el = ref.current;
    // An upload can finish while the preview is showing and the textarea is gone: the image
    // then goes at the end of the text instead of being lost.
    const text = el ? el.value : latest.current;
    const next = change(
      el
        ? { text, start: el.selectionStart, end: el.selectionEnd }
        : { text, start: text.length, end: text.length },
    );
    // Unchanged text renders nothing, and a selection left waiting would move the caret later.
    if (el && next.text !== text) selectAfter.current = { start: next.start, end: next.end };
    onText(next.text);
  }

  function onKeyDown(e: KeyboardEvent) {
    if (!(e.ctrlKey || e.metaKey)) return;
    const change = e.key === "b" ? bold : e.key === "i" ? italic : null;
    if (!change) return;
    e.preventDefault();
    apply(change);
  }

  return { ref, apply, onKeyDown };
}
