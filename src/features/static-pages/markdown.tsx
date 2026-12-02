import ReactMarkdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";
import {
  DESCRIPTION_ELEMENTS,
  descriptionComponents,
  heading,
  SafeLink,
  urlTransform,
} from "@/features/catalog/components/product-description";
import { remarkGfmTables } from "@/features/catalog/remark-gfm-tables";

export type PageKind = "static" | "campaign";

const ALLOWED_ELEMENTS = [...DESCRIPTION_ELEMENTS, "blockquote"];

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
  a: ({ href, children }) => (
    <SafeLink href={href} className="text-primary underline">
      {children}
    </SafeLink>
  ),
};

// A Campaign page shows its title above the text, so the Description's headings (h3 down) fit.
const campaignComponents: Components = {
  ...descriptionComponents,
  ...lists,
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
        remarkPlugins={[remarkGfmTables, remarkBreaks]}
      >
        {source}
      </ReactMarkdown>
    </div>
  );
}
