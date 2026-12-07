import { createFileRoute } from "@tanstack/react-router";
import {
  categoriesQuery,
  coloursQuery,
  productClassesQuery,
} from "@/features/admin/catalog/queries";
import { requirePermission } from "@/features/admin/guard";
import { sourceQuery } from "@/features/admin/import/queries";
import { XmlImportScreen } from "@/features/admin/import/xml-import-screen";

export const Route = createFileRoute("/admin/_app/import-sources/run/$sourceId")({
  beforeLoad: ({ context }) => requirePermission(context.me, "import_catalogue"),
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.query(sourceQuery(Number(params.sourceId))),
      context.queryClient.query(categoriesQuery),
      context.queryClient.query(coloursQuery),
      context.queryClient.query(productClassesQuery),
    ]),
  component: function RunImport() {
    const { sourceId } = Route.useParams();
    return <XmlImportScreen sourceId={Number(sourceId)} />;
  },
});
