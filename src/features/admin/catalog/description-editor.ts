/**
 * Text edits behind the Description toolbar. Each takes the textarea's text and selection and
 * returns the new text and selection, so the component only has to apply the result.
 */

import type { CalloutType } from "@/features/static-pages/blocks";
import type { ContentIcon } from "@/features/static-pages/components/content-icons";

export type Edit = { text: string; start: number; end: number };

/** How many `*` sit right before and after the selection (bold is 2, italics 1, both 3). */
function starRun({ text, start, end }: Edit): number {
  let before = 0;
  while (text[start - 1 - before] === "*") before++;
  let after = 0;
  while (text[end + after] === "*") after++;
  return Math.min(before, after);
}

/** Bold (`**`) or italic (`*`): wrap the selection, or unwrap it when it is already wrapped. */
export function wrapSelection(edit: Edit, marker: string, placeholder: string): Edit {
  const { text, start, end } = edit;
  const n = marker.length;
  const run = starRun(edit);
  // Bold needs two stars of the run, italics an odd one (a lone star, or the third of three).
  const wrapped = n === 2 ? run >= 2 : run % 2 === 1;
  if (wrapped) {
    return {
      text: text.slice(0, start - n) + text.slice(start, end) + text.slice(end + n),
      start: start - n,
      end: end - n,
    };
  }
  const inner = start === end ? placeholder : text.slice(start, end);
  return {
    text: text.slice(0, start) + marker + inner + marker + text.slice(end),
    start: start + n,
    end: start + n + inner.length,
  };
}

export type LineKind = "bullet" | "number" | "h3" | "h1" | "h2" | "quote";

const OWN_MARKER: Record<LineKind, RegExp> = {
  bullet: /^- /,
  number: /^\d+\. /,
  h3: /^### /,
  h1: /^# /,
  h2: /^## /,
  quote: /^> ?/,
};
// Any list or heading marker, so switching from a bullet to a number replaces it.
const ANY_MARKER = /^(?:#{1,6} |[-*+] |\d+[.)] )/;

const MARKER: Record<Exclude<LineKind, "number">, string> = {
  bullet: "- ",
  h3: "### ",
  h1: "# ",
  h2: "## ",
  quote: "> ",
};

/**
 * A heading (h3 is the Description's only one), list or quote marker on every line
 * touched by the selection. Applying it to lines that already have it removes it. A quote goes
 * around whatever the line already is; the others go inside it and replace a heading or list marker.
 */
export function prefixLines(edit: Edit, kind: LineKind): Edit {
  const { text, start, end } = edit;
  const lineStart = text.lastIndexOf("\n", start - 1) + 1;
  const found = text.indexOf("\n", end);
  const lineEnd = found === -1 ? text.length : found;
  const lines = text.slice(lineStart, lineEnd).split("\n");
  const filled = lines.filter((l) => l.trim() !== "");
  // The other markers belong after a quote's, so it is set aside while they are changed.
  const split = (line: string) => {
    const quote = kind === "quote" ? "" : (/^(?:> ?)+/.exec(line)?.[0] ?? "");
    return [quote, line.slice(quote.length)] as const;
  };
  const remove = filled.length > 0 && filled.every((l) => OWN_MARKER[kind].test(split(l)[1]));

  let n = 0;
  const changed = lines.map((line) => {
    if (line.trim() === "") return line;
    const [quote, rest] = split(line);
    if (remove) return quote + rest.replace(OWN_MARKER[kind], "");
    if (kind === "quote" && OWN_MARKER.quote.test(rest)) return line;
    const bare = kind === "quote" ? rest : rest.replace(ANY_MARKER, "");
    n++;
    return `${quote}${kind === "number" ? `${n}. ` : MARKER[kind]}${bare}`;
  });
  const joined = changed.join("\n");
  const result = text.slice(0, lineStart) + joined + text.slice(lineEnd);
  if (start !== end) return { text: result, start: lineStart, end: lineStart + joined.length };
  const firstDelta = (changed[0] ?? "").length - (lines[0] ?? "").length;
  const cursor = Math.max(lineStart, start + firstDelta);
  return { text: result, start: cursor, end: cursor };
}

const LINK_TEXT = "bağlantı metni";
const LINK_ADDRESS = "https://";
export const ALT_PLACEHOLDER = "görsel açıklaması";

/** `[text](https://)`: the selection becomes the text, and the address is left selected. */
export function insertLink({ text, start, end }: Edit): Edit {
  const label = start === end ? LINK_TEXT : text.slice(start, end);
  const link = `[${label}](${LINK_ADDRESS})`;
  const result = text.slice(0, start) + link + text.slice(end);
  if (start === end) return { text: result, start: start + 1, end: start + 1 + label.length };
  const addressAt = start + label.length + 3;
  return { text: result, start: addressAt, end: addressAt + LINK_ADDRESS.length };
}

/** Blank lines needed so `block` stands as its own paragraph between `before` and `after`. */
function gap(side: string, edge: "end" | "start"): string {
  if (side === "") return "";
  const run = edge === "end" ? /\n*$/.exec(side)?.[0] : /^\n*/.exec(side)?.[0];
  return "\n".repeat(Math.max(0, 2 - (run?.length ?? 0)));
}

function insertBlock({ text, start, end }: Edit, block: string, select: string): Edit {
  const before = text.slice(0, start);
  const after = text.slice(end);
  const lead = gap(before, "end");
  const trail = gap(after, "start");
  const at = before.length + lead.length + block.indexOf(select);
  return {
    text: before + lead + block + trail + after,
    start: at,
    end: at + select.length,
  };
}

/** For a block that has no use for the selected text: a caret stays where it is, while a
 * selection is kept and the block goes after its paragraph. Anywhere nearer could split the line
 * or the table the selection is in. */
function pastSelection(edit: Edit): Edit {
  const { text, start, end } = edit;
  if (start === end) return edit;
  const blank = /\n[ \t]*(\n|$)/g;
  // A selection ending in a newline belongs to the line before it.
  blank.lastIndex = text[end - 1] === "\n" ? end - 1 : end;
  const at = blank.exec(text)?.index ?? text.length;
  return { text, start: at, end: at };
}

export function insertImage(edit: Edit, url: string): Edit {
  return insertBlock(pastSelection(edit), `![${ALT_PLACEHOLDER}](${url})`, ALT_PLACEHOLDER);
}

export function insertTable(edit: Edit): Edit {
  const table = "| Başlık 1 | Başlık 2 |\n| --- | --- |\n| Hücre | Hücre |";
  return insertBlock(pastSelection(edit), table, "Başlık 1");
}

// Content block templates (ADR 0014). Selected text becomes the block's body, never lost.
export function insertCollapsible(edit: Edit): Edit {
  const body = edit.text.slice(edit.start, edit.end) || "Yanıt metni";
  const title = "Soru başlığı";
  return insertBlock(edit, `:::collapsible[${title}]\n${body}\n:::`, title);
}

export function insertCallout(edit: Edit, type: CalloutType): Edit {
  const body = edit.text.slice(edit.start, edit.end) || "Önemli not";
  return insertBlock(edit, `:::callout{type="${type}"}\n${body}\n:::`, body);
}

// Longer fences than the other blocks' `:::`, so those fit inside a tab.
export function insertTabs(edit: Edit): Edit {
  const body = edit.text.slice(edit.start, edit.end) || "İlk sekmenin metni";
  const tab = (name: string, text: string) => `::::tab[${name}]\n${text}\n::::`;
  const block = `:::::tabs\n${tab("Sekme 1", body)}\n${tab("Sekme 2", "İkinci sekmenin metni")}\n:::::`;
  return insertBlock(edit, block, "Sekme 1");
}

// A one-line block: the selected text is its label, on one line with its brackets and `<` escaped.
function insertButtonLine(edit: Edit, name: string, fallback: string, attributes: string): Edit {
  const selected = edit.text.slice(edit.start, edit.end).replace(/\s+/g, " ").trim();
  const label = selected.replace(/[[\]\\<]/g, "\\$&") || fallback;
  return insertBlock(edit, `::${name}[${label}]{${attributes}}`, label);
}

export function insertButton(edit: Edit, style: "primary" | "outline", icon?: ContentIcon): Edit {
  const attributes = `href="/" style="${style}"${icon ? ` icon="${icon}"` : ""}`;
  return insertButtonLine(edit, "button", "Düğme yazısı", attributes);
}

export function insertIconButton(edit: Edit, icon: ContentIcon, name: string): Edit {
  return insertButtonLine(edit, "icon-button", name, `href="https://" icon="${icon}"`);
}

/** Images the Dashboard should warn about: no alt text, or the placeholder left in. */
export function imagesMissingAlt(markdown: string): number {
  let missing = 0;
  for (const m of markdown.matchAll(/!\[([^\]]*)\]\([^)]*\)/g)) {
    const alt = (m[1] ?? "").trim();
    if (alt === "" || alt === ALT_PLACEHOLDER) missing++;
  }
  return missing;
}
