import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { productClassesQuery } from "@/features/admin/catalog/queries";
import { requirePermission } from "@/features/admin/guard";
import { overwritableQuery, storeFieldsQuery } from "@/features/admin/import/queries";
import { SourceEditor } from "@/features/admin/import/source-editor";

export const Route = createFileRoute("/admin/_app/import-sources/new")({
  beforeLoad: ({ context }) => requirePermission(context.me, "import_catalogue"),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.query(storeFieldsQuery),
      context.queryClient.query(productClassesQuery),
      context.queryClient.query(overwritableQuery),
    ]),
  component: function NewSource() {
    const navigate = useNavigate();
    return (
      <div className="space-y-4">
        <h1 className="text-lg font-semibold">Yeni XML kaynağı</h1>
        <SourceEditor onSaved={() => navigate({ to: "/admin/import-sources" })} />
      </div>
    );
  },
});
