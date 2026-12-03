import type { ComponentProps } from "react";
import ReactMarkdown, { type Components, type ExtraProps } from "react-markdown";
import remarkBreaks from "remark-breaks";
import {
  DESCRIPTION_ELEMENTS,
  descriptionComponents,
  heading,
  SafeLink,
  urlTransform,
} from "@/features/catalog/components/product-description";
import { remarkGfmTables } from "@/features/catalog/remark-gfm-tables";
import { CALLOUT_LABELS, type CalloutType, remarkContentBlocks, withoutBom } from "./blocks";
import { CONTENT_ICONS, type ContentIcon } from "./components/content-icons";
import { ContentTabs } from "./components/content-tabs";

export type PageKind = "static" | "campaign";

// `details`, `summary`, `aside`, `div` and `section` only ever come from Content blocks: raw HTML is skipped.
const ALLOWED_ELEMENTS = [
  ...DESCRIPTION_ELEMENTS,
  "blockquote",
  "details",
  "summary",
  "aside",
  "div",
  "section",
];

const CALLOUT_STYLES: Record<CalloutType, string> = {
  info: "border-sky-300 bg-sky-50 text-sky-950",
  warning: "border-amber-300 bg-amber-50 text-amber-950",
};

const BUTTON_STYLES = {
  primary: "bg-primary px-4 text-primary-foreground hover:bg-primary/90",
  outline: "border bg-background px-4 text-foreground hover:bg-muted",
  icon: "w-10 justify-center border text-foreground hover:bg-muted",
};

/** A link, drawn as a button or icon button when a Content block made it one. */
function PageLink({
  node,
  href,
  children,
  className,
}: ComponentProps<"a"> & ExtraProps & { className: string }) {
  const kind = node?.properties.dataButton as keyof typeof BUTTON_STYLES | undefined;
  if (!kind)
    return (
      <SafeLink href={href} className={className}>
        {children}
      </SafeLink>
    );
  const Icon = CONTENT_ICONS[node?.properties.dataIcon as ContentIcon]?.Icon;
  return (
    <SafeLink
      href={href}
      data-button={kind}
      title={kind === "icon" ? String(children) : undefined}
      className={`inline-flex min-h-10 max-w-full items-center gap-2 rounded-md py-2 text-sm font-medium wrap-anywhere ${BUTTON_STYLES[kind]}`}
    >
      {Icon && <Icon aria-hidden="true" className="size-4 shrink-0" />}
      {kind === "icon" ? <span className="sr-only">{children}</span> : children}
    </SafeLink>
  );
}

const blocks: Components = {
  // Tabs: each `section` is one tab's panel, its title on the element.
  // A row of buttons or a set of tabs, as marked. Any other `div` is a stray block the parser left behind: its text shows as it is.
  div: ({ node, children }) =>
    node?.properties.dataRow !== undefined ? (
      <div data-row="" className="flex flex-wrap gap-2">
        {children}
      </div>
    ) : node?.properties.dataTabs === undefined ? (
      <div>{children}</div>
    ) : (
      <ContentTabs
        labels={node.children.flatMap((child) =>
          child.type === "element" ? [String(child.properties.dataTab)] : [],
        )}
      >
        {children}
      </ContentTabs>
    ),
  section: ({ children }) => <>{children}</>,
  details: ({ children }) => (
    <details className="min-w-0 space-y-3 break-words rounded-md border px-3 py-2">
      {children}
    </details>
  ),
  summary: ({ children }) => (
    <summary className="cursor-pointer font-semibold text-foreground">{children}</summary>
  ),
  aside: ({ node, children }) => {
    const type = node?.properties.dataType as CalloutType;
    return (
      <aside
        role="note"
        aria-label={CALLOUT_LABELS[type]}
        data-type={type}
        className={`min-w-0 space-y-3 break-words rounded-md border px-3 py-2 ${CALLOUT_STYLES[type]}`}
      >
        {children}
      </aside>
    );
  },
};

// Tailwind's reset removes list markers, so they are put back here.
const lists: Components = {
  ul: ({ children }) => <ul className="list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children, start }) => (
    <ol start={start} className="list-decimal space-y-1 pl-5">
      {children}
    </ol>
  ),
};

// A Static page has no title of its own on screen: its # is the page's h1.
const staticComponents: Components = {
  ...descriptionComponents,
  ...lists,
  ...blocks,
  h1: heading("h1", "text-2xl font-semibold"),
  h2: heading("h2", "text-xl font-semibold"),
  h3: heading("h3", "text-lg font-semibold"),
  h4: heading("h4", "font-semibold"),
  h5: heading("h5", "text-sm font-semibold"),
  h6: heading("h6", "text-sm font-medium"),
  blockquote: ({ children }) => (
    <blockquote className="space-y-2 rounded-md bg-muted px-3 py-2 text-muted-foreground">
      {children}
    </blockquote>
  ),
  a: (props) => <PageLink {...props} className="text-primary underline" />,
};

// A Campaign page shows its title above the text, so the Description's headings (h3 down) fit.
const campaignComponents: Components = {
  ...descriptionComponents,
  ...lists,
  ...blocks,
  a: (props) => <PageLink {...props} className="underline underline-offset-4" />,
  blockquote: ({ children }) => (
    <blockquote className="space-y-2 rounded-md bg-muted px-3 py-2">{children}</blockquote>
  ),
};

const KINDS: Record<PageKind, { className: string; components: Components }> = {
  static: { className: "space-y-4 leading-relaxed", components: staticComponents },
  campaign: {
    className: "max-w-3xl space-y-3 text-muted-foreground",
    components: campaignComponents,
  },
};

/** The text of a Static page or a Campaign page: Markdown, rendered safely, never as raw HTML.
 * The Storefront and the editors' previews both use it. Links and images follow the same rules
 * as a Product Description. */
export function Markdown({ kind, source }: { kind: PageKind; source: string }) {
  return (
    <div className={KINDS[kind].className}>
      <ReactMarkdown
        skipHtml
        urlTransform={urlTransform}
        allowedElements={ALLOWED_ELEMENTS}
        unwrapDisallowed
        components={KINDS[kind].components}
        remarkPlugins={[remarkGfmTables, remarkContentBlocks, remarkBreaks]}
      >
        {withoutBom(source)}
      </ReactMarkdown>
    </div>
  );
}
