import { createFileRoute, redirect } from "@tanstack/react-router";
import { CampaignPageView } from "@/features/campaign-pages/components/campaign-pages";
import { campaignPageQuery } from "@/features/campaign-pages/queries";
import { campaignPageHead } from "@/features/campaign-pages/seo";

export const Route = createFileRoute("/_storefront/kampanyalar/$slug")({
  // An unpublished or unstarted page is a 404 from the API, which the query turns into notFound.
  loader: async ({ context, params }) => {
    const page = await context.queryClient.query(campaignPageQuery(params.slug));
    // The API answers an old address with the renamed page; move to its current URL.
    if (page.slug !== params.slug)
      throw redirect({
        to: "/kampanyalar/$slug",
        params: { slug: page.slug },
        search: true,
        statusCode: 301,
      });
    return { page };
  },
  head: ({ loaderData, match }) =>
    loaderData ? campaignPageHead(loaderData.page, match.context.siteOrigin) : {},
  component: function CampaignPageRoute() {
    const { page } = Route.useLoaderData();
    return <CampaignPageView page={page} />;
  },
});
