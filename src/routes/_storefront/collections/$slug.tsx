import { createFileRoute, redirect } from "@tanstack/react-router";
import { CollectionView } from "@/features/catalog/components/collection-page";
import { collectionPageQuery } from "@/features/catalog/queries";
import { collectionHead } from "@/features/catalog/seo";

export const Route = createFileRoute("/_storefront/collections/$slug")({
  // An unpublished or empty Collection is a 404 from the API, which the query turns into notFound.
  loader: async ({ context, params }) => {
    const collection = await context.queryClient.query(collectionPageQuery(params.slug));
    // The API answers an old address with the renamed page; move to its current URL.
    if (collection.slug !== params.slug)
      throw redirect({
        to: "/collections/$slug",
        params: { slug: collection.slug },
        search: true,
        statusCode: 301,
      });
    return { collection };
  },
  head: ({ loaderData, match }) =>
    loaderData ? collectionHead(loaderData.collection, match.context.siteOrigin) : {},
  component: function CollectionRoute() {
    const { collection } = Route.useLoaderData();
    return <CollectionView collection={collection} />;
  },
});
