import { createFileRoute, redirect } from "@tanstack/react-router";
import { Markdown } from "@/features/static-pages/markdown";
import { staticPageQuery } from "@/features/static-pages/queries";
import { staticPageHead } from "@/features/static-pages/seo";

// Static pages live at the root. Every other route is ranked above this one, and the backend
// refuses their names as page URLs: add a new top-level route to its reserved list too.
export const Route = createFileRoute("/_storefront/$slug")({
  loader: async ({ context, params }) => {
    const page = await context.queryClient.query(staticPageQuery(params.slug));
    // The API resolves an earlier URL to its page; send Shoppers and crawlers to the current one.
    if (page.slug !== params.slug)
      throw redirect({ to: "/$slug", params: { slug: page.slug }, statusCode: 301 });
    return page;
  },
  head: ({ loaderData, match }) =>
    loaderData ? staticPageHead(loaderData, match.context.siteOrigin) : {},
  component: function StaticPageRoute() {
    const page = Route.useLoaderData();
    return (
      <main className="mx-auto max-w-3xl px-4 py-8">
        <Markdown kind="static" source={page.body} />
        <p className="mt-8 text-muted-foreground">Sürüm {page.version}</p>
      </main>
    );
  },
});
