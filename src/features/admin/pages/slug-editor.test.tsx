import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PageRedirects, PageSlugEditor } from "./slug-editor";

const render = (editable: boolean, redirects: string[] = []) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <PageSlugEditor
        page="kvkk"
        slug="kvkk-aydinlatma"
        title="KVKK Aydınlatma Metni"
        redirects={redirects}
        editable={editable}
      />
    </QueryClientProvider>,
  );

describe("PageSlugEditor", () => {
  it("shows the current address and the earlier ones, all at the top level", () => {
    const out = render(true, ["kvkk", "gizlilik"]);
    expect(out).toContain('value="kvkk-aydinlatma"');
    expect(out).toContain("Adresi değiştir");
    expect(out).toContain(">/kvkk<");
    expect(out).toContain(">/gizlilik<");
    expect(out).not.toContain("/yasal/");
  });

  it("offers the address the title would make as the placeholder", () => {
    expect(render(true)).toContain('placeholder="kvkk-aydinlatma-metni"');
  });

  it("starts with the save button disabled: nothing has changed", () => {
    expect(render(true)).toMatch(/<button[^>]*disabled[^>]*>Adresi değiştir/);
  });

  it("says so when there are no earlier addresses", () => {
    expect(render(true)).toContain("Henüz eski bir adres yok.");
  });

  it("renders nothing for someone who may not change it", () => {
    expect(render(false, ["kvkk"])).toBe("");
  });
});

describe("PageRedirects", () => {
  it("lists each earlier address", () => {
    const out = renderToStaticMarkup(<PageRedirects redirects={["a", "b"]} />);
    expect(out.match(/<li/g)).toHaveLength(2);
  });
});
