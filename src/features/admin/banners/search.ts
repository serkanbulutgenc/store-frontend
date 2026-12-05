import { z } from "zod";
import { listSearchSchema } from "../data-table/search";
import { SLOT_KEYS, STATUSES } from "./rules";

/** URL search params of the Banner list. A value the API would refuse falls back to "all". */
export const bannerSearchSchema = listSearchSchema.pick({ page: true, size: true }).extend({
  status: z.enum(STATUSES).optional().catch(undefined),
  slot: z.enum(SLOT_KEYS).optional().catch(undefined),
});

export type BannerSearch = z.infer<typeof bannerSearchSchema>;
