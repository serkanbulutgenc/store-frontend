import { createFileRoute, redirect } from "@tanstack/react-router";
import { ProductPage } from "@/features/catalog/components/product-page";
import { loadProductPage } from "@/features/catalog/product-page-data";
import { productSearchSchema } from "@/features/catalog/product-search";
import { productHead } from "@/features/catalog/seo";

export const Route = createFileRoute("/_storefront/urun/$slug")({
  validateSearch: productSearchSchema,
  loader: async ({ context, params }) => {
    const { product, similar } = await loadProductPage(context.queryClient, params.slug);
    // The API resolves an old slug to its Product; send the Shopper and crawlers to the new URL.
    if (product.slug !== params.slug)
      throw redirect({
        to: "/urun/$slug",
        params: { slug: product.slug },
        search: true,
        statusCode: 301,
      });
    return { product, similar };
  },
  head: ({ loaderData, match }) =>
    loaderData ? productHead(loaderData.product, match.context.siteOrigin) : {},
  // Remount per product (and per link) so selections never leak between products.
  component: function ProductRoute() {
    const { product, similar } = Route.useLoaderData();
    const search = Route.useSearch();
    return (
      <ProductPage
        key={`${product.id}:${search.colour}:${search.size}`}
        product={product}
        similar={similar}
        initial={search}
      />
    );
  },
});
