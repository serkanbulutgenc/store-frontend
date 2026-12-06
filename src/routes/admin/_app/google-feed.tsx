import { createFileRoute } from "@tanstack/react-router";
import { GoogleFeedScreen } from "@/features/admin/catalog/components/google-feed-screen";
import { googleFeedQuery } from "@/features/admin/catalog/queries";
import { requirePermission } from "@/features/admin/guard";

export const Route = createFileRoute("/admin/_app/google-feed")({
  beforeLoad: ({ context }) => requirePermission(context.me, "view_products"),
  loader: ({ context }) => context.queryClient.query(googleFeedQuery),
  component: GoogleFeedScreen,
});
