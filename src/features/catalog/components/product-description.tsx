import type { ComponentProps } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";
import { remarkGfmTables } from "../remark-gfm-tables";

/** The only elements a Description may produce. Anything else keeps its text only. */
export const DESCRIPTION_ELEMENTS = [
  "p",
  "strong",
  "em",
  "br",
  "ul",
  "ol",
  "li",
  "a",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "img",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
];

export const heading = (Tag: "h1" | "h2" | "h3" | "h4" | "h5" | "h6", className: string) =>
  function Heading({ children }: ComponentProps<"h3">) {
    return <Tag className={className}>{children}</Tag>;
  };

// The page owns h1 and h2, so # and ## become h3.
const h3 = heading("h3", "mt-4 text-lg font-semibold text-foreground");

const LINK_PROTOCOLS = /^(https?:|mailto:)/i;

/** A path on this site. `//host` and `/\host` are other sites in disguise, so they are not. */
const isSitePath = (url: string) => url.startsWith("/") && !/^\/[/\\]/.test(url);

/** Links: http(s), mailto and our own pages. Images: only our own `/media/` files. */
export function urlTransform(url: string, key: string): string {
  if (key === "href") return LINK_PROTOCOLS.test(url) || isSitePath(url) ? url : "";
  if (key === "src") return url.startsWith("/media/") ? url : "";
  return "";
}

/** A link that survived `urlTransform`; one it emptied keeps its text only. */
export function SafeLink({ href, children, className }: ComponentProps<"a">) {
  return href ? (
    <a
      href={href}
      // Only links that leave the site are nofollow.
      rel={isSitePath(href) ? undefined : "nofollow noopener"}
      className={className}
    >
      {children}
    </a>
  ) : (
    children
  );
}

export const descriptionComponents: Components = {
  // A wide table scrolls inside its own box instead of widening the page.
  table: ({ children }) => (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm [&_td]:border-b [&_td]:px-3 [&_td]:py-2 [&_th]:border-b-2 [&_th]:px-3 [&_th]:py-2 [&_th]:font-semibold [&_th]:text-foreground">
        {children}
      </table>
    </div>
  ),
  // urlTransform leaves an empty src for anything that is not our own file.
  img: ({ src, alt }) =>
    src ? (
      <img src={src} alt={alt ?? ""} loading="lazy" className="h-auto max-w-full rounded-md" />
    ) : null,
  a: ({ href, children }) => (
    <SafeLink href={href} className="underline underline-offset-4">
      {children}
    </SafeLink>
  ),
  h1: h3,
  h2: h3,
  h3,
  h4: heading("h4", "mt-3 font-semibold text-foreground"),
  h5: heading("h5", "mt-3 text-sm font-semibold text-foreground"),
  h6: heading("h6", "mt-3 text-sm font-medium text-foreground"),
};

/** A Product's Description: Markdown written by Owner or Staff, rendered safely. */
export function ProductDescription({ source }: { source: string }) {
  return (
    <div className="max-w-3xl space-y-3 text-muted-foreground">
      <Markdown
        skipHtml
        urlTransform={urlTransform}
        allowedElements={DESCRIPTION_ELEMENTS}
        unwrapDisallowed
        components={descriptionComponents}
        remarkPlugins={[remarkGfmTables, remarkBreaks]}
      >
        {source}
      </Markdown>
    </div>
  );
}
