import { createFileRoute, redirect } from "@tanstack/react-router";

/** There is no index of Static pages. */
export const Route = createFileRoute("/_storefront/yasal/")({
  beforeLoad: () => {
    throw redirect({ to: "/", statusCode: 301 });
  },
});
