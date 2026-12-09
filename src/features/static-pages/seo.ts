import {
  absoluteUrl,
  type HeadResult,
  metaDescription,
  openGraph,
  STORE_NAME,
} from "@/features/catalog/seo";
import { pageExcerpt } from "./blocks";
import type { StaticPage } from "./queries";

export function staticPageHead(
  page: Pick<StaticPage, "title" | "slug" | "body">,
  origin: string,
): HeadResult {
  const title = `${page.title} | ${STORE_NAME}`;
  const description = metaDescription(
    pageExcerpt(page.body, { skipOpeningHeading: true }),
    `${page.title} - ${STORE_NAME}`,
  );
  const url = absoluteUrl(origin, `/${page.slug}`);
  return {
    meta: [
      { title },
      { name: "description", content: description },
      ...openGraph({ title, description, url, type: "website" }),
    ],
    links: [{ rel: "canonical", href: url }],
    scripts: [],
  };
}
