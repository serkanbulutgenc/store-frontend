/**
 * Content blocks (ADR 0014) in the text of a Static page or Campaign page: `:::name` fences in
 * the `remark-directive` syntax. The renderer, the editor's warnings and the plain-text summary
 * all read the text through here.
 */
import type { Paragraph, Root, RootContent } from "mdast";
import { type ContainerDirective, directiveFromMarkdown } from "mdast-util-directive";
import { directive } from "micromark-extension-directive";
import remarkParse from "remark-parse";
import { type Processor, unified } from "unified";
import { words } from "@/features/catalog/description-excerpt";
import { remarkGfmTables } from "@/features/catalog/remark-gfm-tables";

export const CALLOUT_LABELS = { info: "Bilgi", warning: "Uyarı" } as const;
export type CalloutType = keyof typeof CALLOUT_LABELS;

/** `remark-directive` without its inline `:name` form, which would swallow "Not:abc". No block
 * uses it. */
function remarkBlockSyntax(this: Processor) {
  const data = this.data();
  data.micromarkExtensions = [...(data.micromarkExtensions ?? []), { flow: directive().flow }];
  data.fromMarkdownExtensions = [...(data.fromMarkdownExtensions ?? []), directiveFromMarkdown()];
}

const isLabel = (node: RootContent | undefined): node is Paragraph =>
  node?.type === "paragraph" && Boolean(node.data?.directiveLabel);

function sourceOf(node: RootContent, source: string): string {
  return source.slice(node.position?.start.offset, node.position?.end.offset);
}

/** The parser skips a leading byte-order mark without counting it, so positions in the text
 * would be off by one: take it out first. */
export const withoutBom = (markdown: string) => markdown.replace(/^\uFEFF/, "");

/** The parser lets an unclosed block run to the end of the page. */
function isClosed(node: ContainerDirective, source: string): boolean {
  const lines = sourceOf(node, source).trimEnd().split("\n");
  const opening = /^:+/.exec(lines[0] ?? "")?.[0].length ?? 3;
  const last = /^[\s>]*(:+)\s*$/.exec(lines.at(-1) ?? "")?.[1]?.length ?? 0;
  // A last line that also ends the last child closed that child, or is part of it.
  const inner = node.children.at(-1)?.position?.end.line;
  return lines.length > 1 && last >= opening && inner !== node.position?.end.line;
}

/** Turns a good block into its element and returns null, or says why it is not one. */
function build(node: ContainerDirective, source: string): string | null {
  if (node.name !== "collapsible" && node.name !== "callout")
    return `“${node.name}” adında bir blok yok.`;
  if (!isClosed(node, source)) return "Bir blok “:::” satırıyla kapatılmamış.";
  if (node.name === "collapsible") {
    const label = node.children[0];
    if (!isLabel(label) || !words(label).trim())
      return "Açılır bölümün başlığı eksik: :::collapsible[Başlık]";
    label.data = { ...label.data, hName: "summary" };
    node.data = { hName: "details" };
    return null;
  }
  const type = node.attributes?.type;
  if (type !== "info" && type !== "warning") return "Kutu türü info ya da warning olmalı.";
  node.data = { hName: "aside", hProperties: { dataType: type } };
  return null;
}

/** Builds the blocks of a tree in place. A broken or unknown one is replaced by its inner
 * text, so nothing disappears, and reported. */
function buildBlocks(parent: { children: RootContent[] }, source: string, problems: string[]) {
  parent.children = parent.children.flatMap((node): RootContent[] => {
    if ("children" in node) buildBlocks(node as { children: RootContent[] }, source, problems);
    if (node.type === "containerDirective") {
      const problem = build(node, source);
      if (!problem) return [node];
      problems.push(problem);
      return node.children;
    }
    if (node.type === "leafDirective") {
      problems.push(`“::${node.name}” adında bir blok yok.`);
      const children = node.children.length
        ? node.children
        : [{ type: "text" as const, value: sourceOf(node, source) }];
      return [{ type: "paragraph", children }];
    }
    // A fence the parser could not read stays in the text as typed.
    if (node.type === "paragraph" && /^:{2,}/m.test(sourceOf(node, source)))
      problems.push("“::” ile başlayan bir satır blok olarak okunamadı.");
    return [node];
  });
}

export function remarkContentBlocks(this: Processor) {
  remarkBlockSyntax.call(this);
  return (tree: Root, file: { value: unknown }) => buildBlocks(tree, String(file.value), []);
}

const parser = unified().use(remarkParse).use(remarkGfmTables).use(remarkBlockSyntax);

/** What the editor warns about. Saving stays allowed. */
export function blockProblems(markdown: string): string[] {
  const problems: string[] = [];
  const source = withoutBom(markdown);
  buildBlocks(parser.parse(source), source, problems);
  return [...new Set(problems)];
}

// The backend's rule for Required pages (`CONTENT_BLOCK_LINE`): keep them alike.
const BLOCK_LINE = /^(?:\s|>|[-*+]\s|\d{1,9}[.)]\s)*:{2,}\p{L}/mu;

export const hasContentBlock = (markdown: string) => BLOCK_LINE.test(markdown);

/** Page text as plain words, for places that cannot show it formatted: SEO. */
export function pageExcerpt(markdown: string): string {
  return words(parser.parse(withoutBom(markdown)))
    .replace(/\s+/g, " ")
    .trim();
}
