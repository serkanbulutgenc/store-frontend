import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { requirePermission } from "@/features/admin/guard";
import { storeFieldsQuery } from "@/features/admin/import/queries";
import { SourceEditor } from "@/features/admin/import/source-editor";

export const Route = createFileRoute("/admin/_app/import-sources/new")({
  beforeLoad: ({ context }) => requirePermission(context.me, "import_catalogue"),
  loader: ({ context }) => context.queryClient.query(storeFieldsQuery),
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
