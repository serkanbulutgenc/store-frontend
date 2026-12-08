import { z } from "zod";

const schema = z.object({
  API_INTERNAL_URL: z.url(),
  SESSION_COOKIE_NAME: z.string().min(1),
  /** Public origin, e.g. https://auraagiyim.com. Required in production; canonicals use it, not request headers. */
  SITE_URL: z.url().optional(),
  /** Django's CSRF cookie name; `__Secure-csrftoken` in production. */
  CSRF_COOKIE_NAME: z.string().min(1).default("csrftoken"),
});

export type Env = z.infer<typeof schema>;

function isPublicHttps(address: string | undefined): boolean {
  if (!address) return false;
  const { protocol, hostname } = new URL(address);
  // `hostname` is already normalised: 127.1 becomes 127.0.0.1, and IPv6 keeps its brackets.
  const host = hostname.replace(/\.$/, "");
  if (protocol !== "https:" || host === "[::1]" || /^127(\.\d+){3}$/.test(host)) return false;
  return host !== "localhost" && !host.endsWith(".localhost");
}

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment: ${issues}`);
  }
  // The e2e and local stacks run the production image on http://localhost.
  const realServer = source.NODE_ENV === "production" && source.DEV_STACK !== "True";
  if (realServer && !isPublicHttps(result.data.SITE_URL)) {
    const found = result.data.SITE_URL ?? "unset";
    throw new Error(
      `Invalid environment: SITE_URL: must be the public https address, not ${found}`,
    );
  }
  return result.data;
}

let cached: Env | undefined;

/** Server-only. Validated on first use; throws with a readable message if misconfigured. */
export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
