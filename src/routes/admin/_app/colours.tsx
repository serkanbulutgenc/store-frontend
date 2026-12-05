import { createFileRoute } from "@tanstack/react-router";
import { coloursQuery } from "@/features/admin/catalog/queries";
import { ColoursScreen } from "@/features/admin/catalog/references";
import { listSearchSchema, mergeListSearch } from "@/features/admin/data-table/search";
import { requirePermission } from "@/features/admin/guard";

export const Route = createFileRoute("/admin/_app/colours")({
  validateSearch: listSearchSchema.pick({ page: true, size: true }),
  beforeLoad: ({ context }) => requirePermission(context.me, "manage_colours"),
  loader: ({ context }) => context.queryClient.query(coloursQuery),
  component: function Page() {
    const { me } = Route.useRouteContext();
    const search = Route.useSearch();
    const navigate = Route.useNavigate();
    return (
      <ColoursScreen
        me={me}
        search={search}
        onSearchChange={(patch) => navigate({ search: mergeListSearch(search, patch) })}
      />
    );
  },
});
