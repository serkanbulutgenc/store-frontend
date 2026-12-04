import { createFileRoute } from "@tanstack/react-router";
import { suppliersQuery } from "@/features/admin/catalog/queries";
import { SuppliersScreen } from "@/features/admin/catalog/references";
import { listSearchSchema, mergeListSearch } from "@/features/admin/data-table/search";
import { requirePermission } from "@/features/admin/guard";

export const Route = createFileRoute("/admin/_app/suppliers")({
  validateSearch: listSearchSchema.pick({ page: true, size: true }),
  beforeLoad: ({ context }) => requirePermission(context.me, "manage_suppliers"),
  loader: ({ context }) => context.queryClient.query(suppliersQuery),
  component: function Page() {
    const { me } = Route.useRouteContext();
    const search = Route.useSearch();
    const navigate = Route.useNavigate();
    return (
      <SuppliersScreen
        me={me}
        search={search}
        onSearchChange={(patch) => navigate({ search: mergeListSearch(search, patch) })}
      />
    );
  },
});
