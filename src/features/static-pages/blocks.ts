/**
 * Content blocks (ADR 0014) in the text of a Static page or Campaign page: `:::name` fences in
 * the `remark-directive` syntax. The renderer, the editor's warnings and the plain-text summary
 * all read the text through here.
 */
import type { Link, Paragraph, Root, RootContent } from "mdast";
import {
  type ContainerDirective,
  directiveFromMarkdown,
  type LeafDirective,
} from "mdast-util-directive";
import { directive } from "micromark-extension-directive";
import remarkParse from "remark-parse";
import { type Processor, unified } from "unified";
import { urlTransform } from "@/features/catalog/components/product-description";
import { words } from "@/features/catalog/description-excerpt";
import { remarkGfmTables } from "@/features/catalog/remark-gfm-tables";
import { CONTENT_ICONS } from "./components/content-icons";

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

const isTab = (node: RootContent): node is ContainerDirective =>
  node.type === "containerDirective" && node.name === "tab";

/** A block's title, or "" when it has none to show. */
function title(node: ContainerDirective): string {
  const label = node.children[0];
  return isLabel(label) ? words(label).trim() : "";
}

const UNCLOSED = "Bir blok “:::” satırıyla kapatılmamış.";

/** Turns good tabs into elements and returns null, or says why they are not. A tab is only ever
 * built here, together with the rest, so broken tabs never leave a panel behind. */
function buildTabs(node: ContainerDirective, source: string, inTabs: boolean): string | null {
  if (inTabs) return "Sekmeler iç içe olamaz.";
  // This covers an unclosed tab too: the parser runs it on into the tabs' own closing line.
  if (!isClosed(node, source)) return UNCLOSED;
  const tabs = node.children.filter(isTab);
  if (!tabs.length || tabs.length !== node.children.length)
    return "Sekmeler bloğunda yalnızca sekme olabilir. İçine blok eklediyseniz sekmelerin “:” sayısı bloğunkinden fazla olmalı.";
  if (!tabs.every(title)) return "Bir sekmenin başlığı eksik: ::::tab[Başlık]";
  for (const tab of tabs) {
    tab.data = { hName: "section", hProperties: { dataTab: title(tab) } };
    tab.children = tab.children.slice(1);
  }
  node.data = { hName: "div", hProperties: { dataTabs: "" } };
  return null;
}

/** Turns a good block into its element and returns null, or says why it is not one. */
function build(node: ContainerDirective, source: string, inTabs: boolean): string | null {
  if (node.name === "tabs") return buildTabs(node, source, inTabs);
  if (node.name === "tab") return "Sekme yalnızca sekmeler bloğunun içinde olur.";
  if (node.name !== "collapsible" && node.name !== "callout")
    return `“${node.name}” adında bir blok yok.`;
  if (!isClosed(node, source)) return UNCLOSED;
  if (node.name === "collapsible") {
    const label = node.children[0];
    if (!isLabel(label) || !title(node))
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

/** A good button or icon button as a link, which then follows the link rules. One with a
 * mistake keeps its text: a working link where the address is good, and the mistake reported. */
function buildButton(node: LeafDirective, source: string, problems: string[]): RootContent {
  const label = words(node).trim();
  if (!label) {
    problems.push(`Bir düğmenin yazısı eksik: ::${node.name}[Yazı]{href="/"}`);
    return { type: "paragraph", children: [{ type: "text", value: sourceOf(node, source) }] };
  }
  const { href, icon, style } = node.attributes ?? {};
  // A scheme with nothing after it is the template's address, not yet filled in.
  const given = /^(https?:(\/\/)?|mailto:)$/i.test(href ?? "") ? "" : (href ?? "");
  const url = urlTransform(given, "href");
  if (!url) {
    problems.push(
      given
        ? `“${label}” düğmesinin adresi kullanılamaz: /, https:// ya da mailto: ile başlamalı.`
        : `“${label}” düğmesinin adresi eksik: {href="/"}`,
    );
    return { type: "paragraph", children: [{ type: "text", value: label }] };
  }
  if (node.children.some((child) => child.type === "html"))
    problems.push("Düğme yazısında “<” ile başlayan bölüm gösterilmez; \\< yazın.");
  const iconOnly = node.name === "icon-button";
  const known = icon != null && Object.hasOwn(CONTENT_ICONS, icon);
  if (icon && !known) problems.push(`“${icon}” adında bir simge yok.`);
  if (iconOnly && !icon) problems.push(`“${label}” simge düğmesinin simgesi eksik.`);
  if (!iconOnly && style && style !== "primary" && style !== "outline")
    problems.push("Düğme biçimi primary ya da outline olmalı.");
  const link: Link = { type: "link", url, children: [{ type: "text", value: label }] };
  // An icon button with no icon to show would be empty, so it stays a plain link.
  if (iconOnly && !known) return { type: "paragraph", children: [link] };
  link.data = {
    hProperties: {
      dataButton: iconOnly ? "icon" : style === "outline" ? "outline" : "primary",
      ...(known && { dataIcon: icon }),
    },
  };
  return {
    type: "paragraph",
    data: { hName: "div", hProperties: { dataRow: "" } },
    children: [link],
  };
}

const isRow = (node: RootContent | undefined): node is Paragraph =>
  node?.type === "paragraph" && node.data?.hProperties?.dataRow !== undefined;

/** Buttons that follow each other share one row. */
function joinRows(nodes: RootContent[]): RootContent[] {
  const joined: RootContent[] = [];
  for (const node of nodes) {
    const last = joined.at(-1);
    if (isRow(node) && isRow(last)) last.children.push(...node.children);
    else joined.push(node);
  }
  return joined;
}

/** Builds the blocks of a tree in place. A broken or unknown one is replaced by its inner
 * text, so nothing disappears, and reported. */
function buildBlocks(
  parent: Root | RootContent,
  source: string,
  problems: string[],
  inTabs = false,
) {
  if (!("children" in parent)) return;
  const isTabsBlock = parent.type === "containerDirective" && parent.name === "tabs";
  const built = (parent.children as RootContent[]).flatMap((node): RootContent[] => {
    const within = inTabs || isTabsBlock;
    buildBlocks(node, source, problems, within);
    // A tab among tabs is built with them, by `buildTabs`. Anything else there is built here.
    if (isTabsBlock && isTab(node)) return [node];
    if (node.type === "containerDirective") {
      const problem = build(node, source, within);
      if (!problem) return [node];
      problems.push(problem);
      // Broken tabs give up their tabs' text too.
      return node.name === "tabs"
        ? node.children.flatMap((c) => (isTab(c) ? c.children : [c]))
        : node.children;
    }
    if (node.type === "leafDirective") {
      if (node.name === "button" || node.name === "icon-button")
        return [buildButton(node, source, problems)];
      problems.push(`“::${node.name}” adında bir blok yok.`);
      const children = node.children.length
        ? node.children
        : [{ type: "text" as const, value: sourceOf(node, source) }];
      return [{ type: "paragraph", children }];
    }
    if (node.type === "tableCell" && /::(icon-)?button\b/.test(sourceOf(node, source)))
      problems.push("Tablo içinde düğme olmaz.");
    // A fence the parser could not read stays in the text as typed.
    if (node.type === "paragraph" && /^:{2,}/m.test(sourceOf(node, source)))
      problems.push("“::” ile başlayan bir satır blok olarak okunamadı.");
    return [node];
  });
  parent.children = joinRows(built);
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
export function pageExcerpt(markdown: string, { skipOpeningHeading = false } = {}): string {
  const tree = parser.parse(withoutBom(markdown));
  if (skipOpeningHeading && tree.children[0]?.type === "heading") tree.children.shift();
  return words(tree).replace(/\s+/g, " ").trim();
}
