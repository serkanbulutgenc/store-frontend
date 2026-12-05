import { createFileRoute } from "@tanstack/react-router";
import { CollectionsScreen } from "@/features/admin/collections/collections-screen";
import { collectionsQuery } from "@/features/admin/collections/queries";
import { collectionSearchSchema } from "@/features/admin/collections/search";
import { mergeListSearch } from "@/features/admin/data-table/search";
import { requirePermission } from "@/features/admin/guard";

export const Route = createFileRoute("/admin/_app/collections/")({
  validateSearch: collectionSearchSchema,
  beforeLoad: ({ context }) => requirePermission(context.me, "edit_collections"),
  // Paging happens in the browser, so only the filter reloads the list.
  loaderDeps: ({ search: { status } }) => ({ status }),
  loader: ({ context, deps }) => context.queryClient.query(collectionsQuery(deps.status)),
  component: function CollectionsPage() {
    const search = Route.useSearch();
    const navigate = Route.useNavigate();
    const { me } = Route.useRouteContext();
    if (!me) return null;
    return (
      <CollectionsScreen
        me={me}
        search={search}
        onSearchChange={(patch) => navigate({ search: mergeListSearch(search, patch) })}
      />
    );
  },
});
