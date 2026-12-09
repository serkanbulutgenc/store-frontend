import { describe, expect, it } from "vitest";
import { contactHead } from "./seo";

const ORIGIN = "https://aura.example";
const DESCRIPTION =
  "Auraa Giyim ile iletişime geçin: sipariş, ürün ve iade sorularınız için bize yazın.";

describe("the contact page's head", () => {
  it("has a description, a canonical address and a link preview", () => {
    const head = contactHead(ORIGIN);
    expect(head.meta).toEqual(
      expect.arrayContaining([
        { title: "İletişim | Auraa Giyim" },
        { name: "description", content: DESCRIPTION },
        { property: "og:description", content: DESCRIPTION },
        { property: "og:url", content: `${ORIGIN}/iletisim` },
      ]),
    );
    expect(head.links).toEqual([{ rel: "canonical", href: `${ORIGIN}/iletisim` }]);
  });
});
