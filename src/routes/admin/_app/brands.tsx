import { createFileRoute } from "@tanstack/react-router";
import { brandsQuery } from "@/features/admin/catalog/queries";
import { BrandsScreen } from "@/features/admin/catalog/references";
import { listSearchSchema, mergeListSearch } from "@/features/admin/data-table/search";
import { requirePermission } from "@/features/admin/guard";

export const Route = createFileRoute("/admin/_app/brands")({
  validateSearch: listSearchSchema.pick({ page: true, size: true }),
  beforeLoad: ({ context }) => requirePermission(context.me, "manage_brands"),
  loader: ({ context }) => context.queryClient.query(brandsQuery),
  component: function Page() {
    const { me } = Route.useRouteContext();
    const search = Route.useSearch();
    const navigate = Route.useNavigate();
    return (
      <BrandsScreen
        me={me}
        search={search}
        onSearchChange={(patch) => navigate({ search: mergeListSearch(search, patch) })}
      />
    );
  },
});
