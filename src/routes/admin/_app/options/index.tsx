import { createFileRoute } from "@tanstack/react-router";
import { optionsQuery } from "@/features/admin/catalog/queries";
import { listSearchSchema, mergeListSearch } from "@/features/admin/data-table/search";
import { requirePermission } from "@/features/admin/guard";
import { OptionsScreen } from "@/features/admin/options/options-screen";

export const Route = createFileRoute("/admin/_app/options/")({
  validateSearch: listSearchSchema.pick({ page: true, size: true }),
  beforeLoad: ({ context }) => requirePermission(context.me, "manage_options"),
  loader: ({ context }) => context.queryClient.query(optionsQuery),
  component: function Page() {
    const { me } = Route.useRouteContext();
    const search = Route.useSearch();
    const navigate = Route.useNavigate();
    return (
      <OptionsScreen
        me={me}
        search={search}
        onSearchChange={(patch) => navigate({ search: mergeListSearch(search, patch) })}
      />
    );
  },
});
