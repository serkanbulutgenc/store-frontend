import { createFileRoute } from "@tanstack/react-router";
import { ProductClassesScreen } from "@/features/admin/catalog/product-classes";
import { productClassesQuery } from "@/features/admin/catalog/queries";
import { listSearchSchema, mergeListSearch } from "@/features/admin/data-table/search";
import { requirePermission } from "@/features/admin/guard";

export const Route = createFileRoute("/admin/_app/product-classes/")({
  validateSearch: listSearchSchema.pick({ page: true, size: true }),
  beforeLoad: ({ context }) => requirePermission(context.me, "manage_product_classes"),
  loader: ({ context }) => context.queryClient.query(productClassesQuery),
  component: function Page() {
    const { me } = Route.useRouteContext();
    const search = Route.useSearch();
    const navigate = Route.useNavigate();
    return (
      <ProductClassesScreen
        me={me}
        search={search}
        onSearchChange={(patch) => navigate({ search: mergeListSearch(search, patch) })}
      />
    );
  },
});
