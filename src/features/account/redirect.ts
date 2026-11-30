/** Only same-site paths are valid post-login targets: never `//host` or a full URL. */
export function safeRedirect(value: string | undefined, fallback = "/hesap"): string {
  if (
    !value?.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    [...value].some((c) => c.charCodeAt(0) <= 32)
  )
    return fallback;
  return value;
}

/** Sign-in, register and the emailed-link pages: not somewhere to come back to. */
const AUTH_PAGE = /^\/hesap\/(giris|kayit|sifre-sifirla|eposta-dogrula)(\/|$)/;

/**
 * Where signing in from this page should return to. An auth page passes on the target it
 * already carries, if any.
 */
export function returnPath(location: {
  pathname: string;
  href: string;
  search: object;
}): string | undefined {
  if (!AUTH_PAGE.test(location.pathname)) return location.href;
  const { redirect } = location.search as { redirect?: unknown };
  return typeof redirect === "string" ? redirect : undefined;
}
