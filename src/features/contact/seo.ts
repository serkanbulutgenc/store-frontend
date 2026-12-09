import { absoluteUrl, type HeadResult, openGraph, STORE_NAME } from "@/features/catalog/seo";

export function contactHead(origin: string): HeadResult {
  const title = `İletişim | ${STORE_NAME}`;
  const description = `${STORE_NAME} ile iletişime geçin: sipariş, ürün ve iade sorularınız için bize yazın.`;
  const url = absoluteUrl(origin, "/iletisim");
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
