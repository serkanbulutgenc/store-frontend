import { definePlugin } from "nitro";
import { getEnv } from "../../src/env";

/** Refuse to start on a bad environment, rather than failing on the first request. */
export default definePlugin(() => {
  getEnv();
});
