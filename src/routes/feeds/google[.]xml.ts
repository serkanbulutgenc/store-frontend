import { createFileRoute } from "@tanstack/react-router";
import { seoHandler } from "@/lib/api/seo-proxy";

// The Google Product feed Merchant Center fetches; Django builds it, Start serves it on
// the one public origin, as it does the sitemap.
export const Route = createFileRoute("/feeds/google.xml")({
  server: { handlers: { GET: seoHandler("/feeds/google.xml") } },
});
