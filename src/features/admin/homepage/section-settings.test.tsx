import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Section } from "./layout";
import { SectionSettings } from "./section-settings";

const slides = (count: number) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <SectionSettings
        section={
          {
            id: "s",
            type: "slider",
            settings: {
              source: "own",
              count: 5,
              banner_ids: Array.from({ length: count }, (_, i) => i + 1),
            },
          } as Section
        }
        onChange={() => {}}
      />
    </QueryClientProvider>,
  );

describe("own slides", () => {
  it("takes a new slide while there are fewer than six", () => {
    expect(slides(5)).toContain("Yeni slayt");
  });

  it("takes no new slide at six", () => {
    const out = slides(6);
    expect(out).not.toContain("Yeni slayt");
    expect(out).toContain("En fazla 6 slayt gösterilir.");
  });

  it("keeps more than six saved slides listed so they can be removed", () => {
    const out = slides(8);
    expect(out).not.toContain("Yeni slayt");
    expect(out).toContain("Slayt 8: kaldır");
  });
});
