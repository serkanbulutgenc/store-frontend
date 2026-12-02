import { createFileRoute, redirect } from "@tanstack/react-router";
import { staticPageQuery } from "@/features/static-pages/queries";

/** The old address of a Static page: any URL it has had leads to its current one. */
export const Route = createFileRoute("/_storefront/yasal/$slug")({
  loader: async ({ context, params }) => {
    const page = await context.queryClient.query(staticPageQuery(params.slug));
    throw redirect({ to: "/$slug", params: { slug: page.slug }, statusCode: 301 });
  },
});
