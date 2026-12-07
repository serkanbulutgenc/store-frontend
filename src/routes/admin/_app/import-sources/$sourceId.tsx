import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { productClassesQuery } from "@/features/admin/catalog/queries";
import { requirePermission } from "@/features/admin/guard";
import { overwritableQuery, sourceQuery, storeFieldsQuery } from "@/features/admin/import/queries";
import { SourceEditor } from "@/features/admin/import/source-editor";

export const Route = createFileRoute("/admin/_app/import-sources/$sourceId")({
  beforeLoad: ({ context }) => requirePermission(context.me, "import_catalogue"),
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.query(storeFieldsQuery),
      context.queryClient.query(productClassesQuery),
      context.queryClient.query(overwritableQuery),
      context.queryClient.query(sourceQuery(Number(params.sourceId))),
    ]),
  component: function EditSource() {
    const { sourceId } = Route.useParams();
    const navigate = useNavigate();
    return (
      <div className="space-y-4">
        <h1 className="text-lg font-semibold">XML kaynağı</h1>
        <SourceEditor
          sourceId={Number(sourceId)}
          onSaved={() => navigate({ to: "/admin/import-sources" })}
        />
      </div>
    );
  },
});
