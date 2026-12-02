import { createFileRoute } from "@tanstack/react-router";
import { requirePermission } from "@/features/admin/guard";
import { PagesScreen } from "@/features/admin/pages/pages-screen";
import { pagesAdminQuery } from "@/features/admin/pages/queries";

export const Route = createFileRoute("/admin/_app/pages/")({
  beforeLoad: ({ context }) => requirePermission(context.me, "manage_static_pages"),
  loader: ({ context }) => context.queryClient.query(pagesAdminQuery),
  component: PagesScreen,
});
