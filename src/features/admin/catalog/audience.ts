import { z } from "zod";
import type { components } from "../../../../api/specs/openapi-admin";

export type Gender = components["schemas"]["Gender"];
export type AgeGroup = components["schemas"]["AgeGroup"];

const GENDERS: Record<Gender, string> = { female: "Kadın", male: "Erkek", unisex: "Unisex" };
const AGE_GROUPS: Record<AgeGroup, string> = {
  newborn: "Yenidoğan",
  infant: "Bebek",
  toddler: "Küçük çocuk",
  kids: "Çocuk",
  adult: "Yetişkin",
};

const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

export const GENDER_OPTIONS = options(GENDERS);
export const AGE_GROUP_OPTIONS = options(AGE_GROUPS);

/** A select's value: one of the fixed list, or "" for none. */
export const genderSchema = z.enum(["", ...(Object.keys(GENDERS) as Gender[])]);
export const ageGroupSchema = z.enum(["", ...(Object.keys(AGE_GROUPS) as AgeGroup[])]);

const inherit = (label: string | undefined) => `Sınıf varsayılanı (${label ?? "yok"})`;

/** The Product form's empty choice, naming what the Product class would give. */
export const inheritedGender = (value: Gender | null | undefined) =>
  inherit(value ? GENDERS[value] : undefined);
export const inheritedAgeGroup = (value: AgeGroup | null | undefined) =>
  inherit(value ? AGE_GROUPS[value] : undefined);
