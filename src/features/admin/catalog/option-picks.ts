import type { components } from "../../../../api/specs/openapi-admin";

type OptionOut = components["schemas"]["OptionOut"];
type ClassOptionOut = components["schemas"]["ClassOptionOut"];

/** One Option a class picks; the form keeps the whole list as one JSON string. */
export type Pick = { option_id: number; changes_photos: boolean };

export const MAX_PICKS = 3;

export const MEANINGS = [
  { value: "", label: "Anlamsız (yalnızca ad)" },
  { value: "colour", label: "Renk" },
  { value: "size", label: "Beden" },
  { value: "material", label: "Kumaş / malzeme" },
  { value: "pattern", label: "Desen" },
];

export const meaningLabel = (meaning: string) =>
  MEANINGS.find((m) => m.value === meaning)?.label.split(" (")[0] ?? meaning;

export function parsePicks(raw: string): Pick[] {
  try {
    const parsed = JSON.parse(raw) as Pick[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const picksOf = (options: ClassOptionOut[]): Pick[] =>
  options.map((o) => ({ option_id: o.id, changes_photos: o.changes_photos }));

/** The Options still free to add after `picks`: not picked, and none with a meaning already
 * picked (the API refuses two Options of one meaning). */
export function pickable(all: OptionOut[], picks: Pick[], keep?: number): OptionOut[] {
  const taken = new Set(picks.filter((p) => p.option_id !== keep).map((p) => p.option_id));
  const meanings = new Set(all.filter((o) => taken.has(o.id) && o.meaning).map((o) => o.meaning));
  return all.filter((o) => !taken.has(o.id) && !(o.meaning && meanings.has(o.meaning)));
}

/** Only one Option may change the Photos: ticking one clears the others. */
export function withPhotoOption(picks: Pick[], index: number, on: boolean): Pick[] {
  return picks.map((p, i) => ({ ...p, changes_photos: i === index ? on : false }));
}

export const hasSizeOption = (options: ClassOptionOut[]) =>
  options.some((o) => o.meaning === "size");

export const samePicks = (a: Pick[], b: Pick[]) => JSON.stringify(a) === JSON.stringify(b);
