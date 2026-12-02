import { createFileRoute } from "@tanstack/react-router";
import { requirePermission } from "@/features/admin/guard";
import { NewPage } from "@/features/admin/pages/new-page";

export const Route = createFileRoute("/admin/_app/pages/new")({
  beforeLoad: ({ context }) => requirePermission(context.me, "manage_static_pages"),
  component: NewPage,
});
