import { describe, expect, it } from "vitest";
import {
  hasSizeOption,
  type Pick,
  parsePicks,
  pickable,
  samePicks,
  withPhotoOption,
} from "./option-picks";

const opt = (id: number, name: string, meaning = "") =>
  ({ id, name, meaning, class_count: 0, values: [] }) as Parameters<typeof pickable>[0][number];
const all = [
  opt(1, "Renk", "colour"),
  opt(2, "Beden", "size"),
  opt(3, "Renk 2", "colour"),
  opt(4, "Not"),
];
const pick = (option_id: number, changes_photos = false): Pick => ({ option_id, changes_photos });

describe("pickable", () => {
  it("leaves out what is picked and anything with a meaning already picked", () => {
    expect(pickable(all, [pick(1)]).map((o) => o.id)).toEqual([2, 4]);
  });

  it("keeps the Option being changed and the ones without a meaning", () => {
    expect(pickable(all, [pick(1), pick(4)], 1).map((o) => o.id)).toEqual([1, 2, 3]);
  });
});

describe("withPhotoOption", () => {
  it("lets only one Option change the Photos", () => {
    const next = withPhotoOption([pick(1, true), pick(2)], 1, true);
    expect(next.map((p) => p.changes_photos)).toEqual([false, true]);
  });

  it("can turn it off", () => {
    expect(withPhotoOption([pick(1, true)], 0, false)[0]?.changes_photos).toBe(false);
  });
});

it("reads the picks back from the form string, and an empty one on bad text", () => {
  expect(parsePicks(JSON.stringify([pick(2, true)]))).toEqual([pick(2, true)]);
  expect(parsePicks("not json")).toEqual([]);
  expect(samePicks([pick(1)], [pick(1)])).toBe(true);
  expect(samePicks([pick(1)], [pick(1, true)])).toBe(false);
});

it("offers the Size guide only to a class with a size-meaning Option", () => {
  const out = (meaning: string) => [{ meaning }] as Parameters<typeof hasSizeOption>[0];
  expect(hasSizeOption(out("size"))).toBe(true);
  expect(hasSizeOption(out("colour"))).toBe(false);
  expect(hasSizeOption([])).toBe(false);
});
