import { describe, expect, it } from "vitest";
import { renderInStorefront } from "@/features/catalog/components/render-in-storefront";
import type { MenuNode } from "../menu-link";
import { DesktopHeaderMenu } from "./header-menu";

const node = (label: string, url: string | null, children: MenuNode[] = []): MenuNode => ({
  label,
  url,
  external: false,
  image_url: null,
  children,
});

const menu = [
  node("Giyim", "/kategori/giyim", [
    node("Elbise", "/kategori/elbise", [node("Midi elbise", "/kategori/midi-elbise")]),
    node("Grup", null, [node("Tunik", "/kategori/tunik")]),
  ]),
  node("Kampanyalar", "/kampanyalar/kis"),
];

describe("DesktopHeaderMenu in the server HTML", () => {
  it("links every item at every level while all panels are closed", () => {
    const out = renderInStorefront(<DesktopHeaderMenu items={menu} />);
    for (const href of [
      "/kategori/giyim",
      "/kategori/elbise",
      "/kategori/midi-elbise",
      "/kategori/tunik",
      "/kampanyalar/kis",
    ]) {
      expect(out).toContain(`href="${href}"`);
    }
  });
});
