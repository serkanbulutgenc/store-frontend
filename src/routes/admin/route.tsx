import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/admin")({
  ssr: false,
  // Here, not on a child: the server renders no head below a client-only route.
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  component: () => (
    <div data-theme="admin" className="min-h-screen bg-background text-foreground">
      <Outlet />
    </div>
  ),
});
