import { createFileRoute } from "@tanstack/react-router";
import { requirePermission } from "@/features/admin/guard";
import { sourcesQuery } from "@/features/admin/import/queries";
import { SourcesScreen } from "@/features/admin/import/sources-screen";

export const Route = createFileRoute("/admin/_app/import-sources/")({
  beforeLoad: ({ context }) => requirePermission(context.me, "import_catalogue"),
  loader: ({ context }) => context.queryClient.query(sourcesQuery),
  component: SourcesScreen,
});
