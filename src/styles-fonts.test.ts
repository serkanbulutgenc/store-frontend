import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Route } from "@/routes/__root";

const css = readFileSync("src/styles.css", "utf8");

const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return sources(p);
    return /\.(tsx?|css)$/.test(f) && !/\.test\./.test(f) ? [p] : [];
  });

describe("fonts come from the shop's own domain", () => {
  it("never asks Google Fonts for anything", () => {
    const offenders = sources("src").filter((f) =>
      /fonts\.(googleapis|gstatic)\.com/.test(readFileSync(f, "utf8")),
    );
    expect(offenders).toEqual([]);
  });
  it("has no font link in the page head", () => {
    const head = (Route.options.head as () => { links?: { href?: string }[] })();
    const hrefs = (head.links ?? []).map((l) => l.href ?? "");
    expect(hrefs.filter((h) => /^https?:/.test(h))).toEqual([]);
  });
});

/** The unicode-range ints of every @font-face in a font package's CSS. */
const faces = (file: string) =>
  [...readFileSync(`node_modules/${file}`, "utf8").matchAll(/@font-face\s*{[^}]*}/g)].map((m) => ({
    family: /font-family:\s*'([^']+)'/.exec(m[0])?.[1],
    ranges: [
      ...(/unicode-range:\s*([^;]+);/.exec(m[0])?.[1] ?? "").matchAll(
        /U\+([0-9A-F]+)(?:-([0-9A-F]+))?/gi,
      ),
    ].map((r) => [Number.parseInt(r[1] ?? "0", 16), Number.parseInt(r[2] ?? r[1] ?? "0", 16)]),
  }));
const covers = (f: { ranges: number[][] }, code: number) =>
  f.ranges.some(([lo, hi]) => (lo ?? 0) <= code && code <= (hi ?? 0));

describe("the font packages behind styles.css", () => {
  const imported = [...css.matchAll(/@import\s+"(@fontsource-variable\/[^"]+)"/g)].map(
    (m) => m[1] ?? "",
  );
  const declared = imported.flatMap(faces);
  const used = [...css.matchAll(/--font-(?:body|display):\s*"([^"]+)"/g)].map((m) => m[1]);

  it("are imported", () => {
    expect(imported.length).toBeGreaterThan(0);
  });
  it("declare every family the page asks for", () => {
    expect(used.length).toBeGreaterThan(0);
    for (const family of used) expect(declared.map((d) => d.family)).toContain(family);
  });
  it.each([
    ["Ğ", 0x11e],
    ["İ", 0x130],
    ["Ş", 0x15e],
    ["ı", 0x131],
    ["ö", 0xf6],
  ])("cover the Turkish letter %s in every family", (_, code) => {
    for (const family of new Set(used)) {
      const own = declared.filter((d) => d.family === family);
      expect(
        own.some((f) => covers(f, code)),
        `${family} lacks U+${code.toString(16)}`,
      ).toBe(true);
    }
  });
});
