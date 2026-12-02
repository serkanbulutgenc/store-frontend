import { createFileRoute } from "@tanstack/react-router";
import { NotFoundState } from "@/components/route-states";
import { requirePermission } from "@/features/admin/guard";
import { PageEditor } from "@/features/admin/pages/page-editor";
import { pageAdminQuery, pageVersionsQuery } from "@/features/admin/pages/queries";

export const Route = createFileRoute("/admin/_app/pages/$page")({
  notFoundComponent: () => <NotFoundState home="/admin" />,
  beforeLoad: ({ context }) => requirePermission(context.me, "manage_static_pages"),
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.query(pageAdminQuery(params.page)),
      context.queryClient.query(pageVersionsQuery(params.page)),
    ]),
  component: function PageRoute() {
    const { page } = Route.useParams();
    return <PageEditor page={page} />;
  },
});
