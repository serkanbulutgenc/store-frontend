import { z } from "zod";
import { listSearchSchema } from "../data-table/search";
import { COLLECTION_STATUSES } from "./rules";

/** URL search params of the Collections list. A status the API would refuse falls back to "all". */
export const collectionSearchSchema = listSearchSchema.pick({ page: true, size: true }).extend({
  status: z.enum(COLLECTION_STATUSES).optional().catch(undefined),
});

export type CollectionSearch = z.infer<typeof collectionSearchSchema>;
