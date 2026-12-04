import { createFileRoute } from "@tanstack/react-router";
import { listSearchSchema, mergeListSearch } from "@/features/admin/data-table/search";
import { requirePermission } from "@/features/admin/guard";
import { PagesScreen } from "@/features/admin/pages/pages-screen";
import { pagesAdminQuery } from "@/features/admin/pages/queries";

export const Route = createFileRoute("/admin/_app/pages/")({
  validateSearch: listSearchSchema.pick({ page: true, size: true }),
  beforeLoad: ({ context }) => requirePermission(context.me, "edit_static_pages"),
  loader: ({ context }) => context.queryClient.query(pagesAdminQuery),
  component: function Page() {
    const search = Route.useSearch();
    const navigate = Route.useNavigate();
    const { me } = Route.useRouteContext();
    if (!me) return null;
    return (
      <PagesScreen
        me={me}
        search={search}
        onSearchChange={(patch) => navigate({ search: mergeListSearch(search, patch) })}
      />
    );
  },
});
